/**
 * Cloudflare Pages Function: POST /api/lead
 *
 * Validates a /review form submission, creates a lead ID, decides if the lead is qualified,
 * and forwards it as JSON to the Google Apps Script web app (which saves it to Google Sheets and emails Edwin).
 *
 * Environment variables (Cloudflare dashboard, Settings, Variables and Secrets):
 *   LEADS_WEBHOOK_URL   Apps Script web app URL (ends in /exec)
 *   LEADS_SECRET        Shared secret, must match LEADS_SECRET in the Apps Script
 * Optional, off by default (server side Meta Conversions API):
 *   CAPI_ENABLED        set to "true" to switch it on
 *   META_PIXEL_ID       the same Pixel ID as PIXEL_ID in src/config.ts
 *   META_ACCESS_TOKEN   Conversions API access token from Events Manager
 *   META_TEST_EVENT_CODE  optional, only while testing in the Test Events tab
 * Optional: a KV namespace bound as LEADS_RATE_LIMIT makes rate limiting work across all servers.
 *
 * Personal data is never logged.
 */

const SERVICES = [
  'Google Ads',
  'Meta Ads',
  'CRM system for your business',
  'AI employees for your business',
  'Help me with AI adoption in my business',
];
const AD_SERVICES = ['Google Ads', 'Meta Ads'];
const SPENDS = [
  'Under KES 50,000',
  'KES 50,000 to 150,000',
  'KES 150,000 to 500,000',
  'Above KES 500,000',
  'Not running ads yet',
];
const ROLES = ['I make the decision', 'I lead marketing'];
const TRACKING = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid', 'page_url'];

const RATE_LIMIT = 5; // submissions
const RATE_WINDOW = 10 * 60; // seconds
const memoryHits = new Map(); // fallback when no KV namespace is bound (per server instance)

export async function onRequestPost(context) {
  const { request, env } = context;
  const wantsJson = (request.headers.get('accept') || '').includes('application/json');
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const base = new URL(request.url).origin;

  if (await isRateLimited(env, ip)) {
    return reply(wantsJson, 429, { ok: false, message: 'Too many requests. Please wait a few minutes and try again.' }, base);
  }

  let input;
  try {
    input = await readBody(request);
  } catch {
    return reply(wantsJson, 400, { ok: false, message: 'We could not read the form. Please try again.' }, base);
  }

  // Honeypot: bots fill the hidden field. Pretend it worked and drop the submission.
  if (clean(input.website, 200)) {
    return reply(wantsJson, 200, { ok: true, leadId: '', qualified: false }, base);
  }

  const { lead, errors } = validate(input);
  if (Object.keys(errors).length) {
    return reply(wantsJson, 400, { ok: false, errors, message: 'Please check the highlighted fields.' }, base);
  }

  lead.leadId = makeLeadId();
  lead.qualified = !(AD_SERVICES.includes(lead.service) && lead.spend === 'Under KES 50,000');

  // Forward to Google Sheets and email. The visitor sees success even if this fails.
  const forward = sendToWebhook(env, lead);
  const capi = lead.qualified ? sendConversionsApi(env, lead, request) : Promise.resolve();
  context.waitUntil(capi);
  await forward;

  return reply(wantsJson, 200, { ok: true, leadId: lead.leadId, qualified: lead.qualified }, base);
}

export function onRequest() {
  return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } });
}

/* ---------- helpers ---------- */

async function readBody(request) {
  const type = request.headers.get('content-type') || '';
  if (type.includes('application/json')) {
    const data = await request.json();
    return data && typeof data === 'object' ? data : {};
  }
  const form = await request.formData();
  const out = {};
  for (const [k, v] of form.entries()) out[k] = typeof v === 'string' ? v : '';
  return out;
}

function clean(value, max) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function normalisePhone(raw) {
  let v = String(raw ?? '').replace(/[\s().-]/g, '');
  if (/^00\d/.test(v)) v = '+' + v.slice(2);
  if (/^0\d{9}$/.test(v)) v = '+254' + v.slice(1);
  if (/^[17]\d{8}$/.test(v)) v = '+254' + v;
  return v;
}

function validate(input) {
  const errors = {};
  const lead = {
    firstName: clean(input.first_name, 60),
    lastName: clean(input.last_name, 60),
    phone: normalisePhone(input.phone),
    email: clean(input.email, 120).toLowerCase(),
    company: clean(input.company, 120),
    jobTitle: clean(input.job_title, 80),
    role: clean(input.role, 60),
    service: clean(input.service, 80),
    spend: clean(input.spend, 80),
  };
  for (const k of TRACKING) lead[k] = clean(input[k], k === 'page_url' ? 1000 : 300);

  if (!lead.firstName) errors.first_name = 'Enter your first name.';
  if (!lead.lastName) errors.last_name = 'Enter your last name.';
  if (!/^\+[1-9]\d{7,14}$/.test(lead.phone)) errors.phone = 'Enter a valid phone number with the country code.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(lead.email)) errors.email = 'Enter a valid email address.';
  if (!lead.company) errors.company = 'Enter your company name.';
  if (!lead.jobTitle) errors.job_title = 'Enter your job title.';
  if (!ROLES.includes(lead.role)) errors.role = 'Choose your role in this decision.';
  if (!SERVICES.includes(lead.service)) errors.service = 'Choose the service you need.';
  if (AD_SERVICES.includes(lead.service)) {
    if (!SPENDS.includes(lead.spend)) errors.spend = 'Choose your monthly ad spend.';
  } else {
    lead.spend = '';
  }
  const consent = String(input.consent ?? '').toLowerCase();
  if (!['yes', 'on', 'true'].includes(consent)) errors.consent = 'Tick the box so we can contact you about your enquiry.';

  return { lead, errors };
}

function makeLeadId() {
  const d = new Date();
  const ymd = d.toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase();
  return `EFL${ymd}${rand}`;
}

async function sendToWebhook(env, lead) {
  if (!env.LEADS_WEBHOOK_URL || !env.LEADS_SECRET) {
    console.error('lead webhook not configured: set LEADS_WEBHOOK_URL and LEADS_SECRET');
    return;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(env.LEADS_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        secret: env.LEADS_SECRET,
        lead: {
          leadId: lead.leadId,
          firstName: lead.firstName,
          lastName: lead.lastName,
          phone: lead.phone,
          email: lead.email,
          company: lead.company,
          jobTitle: lead.jobTitle,
          role: lead.role,
          service: lead.service,
          spend: lead.spend,
          qualified: lead.qualified ? 'Yes' : 'No',
          utmSource: lead.utm_source,
          utmMedium: lead.utm_medium,
          utmCampaign: lead.utm_campaign,
          utmContent: lead.utm_content,
          utmTerm: lead.utm_term,
          fbclid: lead.fbclid,
          pageUrl: lead.page_url,
        },
      }),
      redirect: 'follow',
      signal: controller.signal,
    });
    let result = null;
    try { result = await res.json(); } catch { /* Apps Script returned HTML, usually a setup problem */ }
    if (!res.ok || !result || result.ok !== true) {
      console.error(`lead webhook failed: status ${res.status}, lead ${lead.leadId}, reason ${result && result.error ? result.error : 'unknown'}`);
    }
  } catch (err) {
    console.error(`lead webhook error for lead ${lead.leadId}: ${err && err.name ? err.name : 'error'}`);
  } finally {
    clearTimeout(timer);
  }
}

async function sha256(value) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function sendConversionsApi(env, lead, request) {
  if (env.CAPI_ENABLED !== 'true' || !env.META_ACCESS_TOKEN || !env.META_PIXEL_ID) return;
  try {
    const userData = {
      em: [await sha256(lead.email.trim().toLowerCase())],
      ph: [await sha256(lead.phone.replace(/\D/g, ''))],
      client_ip_address: request.headers.get('cf-connecting-ip') || undefined,
      client_user_agent: request.headers.get('user-agent') || undefined,
    };
    const cookies = request.headers.get('cookie') || '';
    const readCookie = (name) => {
      const m = cookies.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
      return m ? decodeURIComponent(m[1]) : '';
    };
    const fbp = readCookie('_fbp');
    const fbc = readCookie('_fbc');
    if (fbp) userData.fbp = fbp;
    if (fbc) userData.fbc = fbc;
    else if (lead.fbclid) userData.fbc = `fb.1.${Date.now()}.${lead.fbclid}`;
    const body = {
      data: [{
        event_name: 'Lead',
        event_time: Math.floor(Date.now() / 1000),
        event_id: lead.leadId,
        action_source: 'website',
        event_source_url: lead.page_url || 'https://www.eflapydigital.com/review/',
        user_data: userData,
        custom_data: { content_name: lead.service },
      }],
    };
    if (env.META_TEST_EVENT_CODE) body.test_event_code = env.META_TEST_EVENT_CODE;
    const url = `https://graph.facebook.com/v21.0/${encodeURIComponent(env.META_PIXEL_ID)}/events?access_token=${encodeURIComponent(env.META_ACCESS_TOKEN)}`;
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!res.ok) console.error(`conversions api failed: status ${res.status}, lead ${lead.leadId}`);
  } catch (err) {
    console.error(`conversions api error for lead ${lead.leadId}: ${err && err.name ? err.name : 'error'}`);
  }
}

async function isRateLimited(env, ip) {
  const key = `rl:${ip}`;
  if (env.LEADS_RATE_LIMIT && typeof env.LEADS_RATE_LIMIT.get === 'function') {
    try {
      const count = parseInt((await env.LEADS_RATE_LIMIT.get(key)) || '0', 10);
      if (count >= RATE_LIMIT) return true;
      await env.LEADS_RATE_LIMIT.put(key, String(count + 1), { expirationTtl: RATE_WINDOW });
      return false;
    } catch {
      /* fall through to memory */
    }
  }
  const now = Date.now();
  const hits = (memoryHits.get(key) || []).filter((t) => now - t < RATE_WINDOW * 1000);
  if (hits.length >= RATE_LIMIT) { memoryHits.set(key, hits); return true; }
  hits.push(now);
  memoryHits.set(key, hits);
  if (memoryHits.size > 5000) memoryHits.clear();
  return false;
}

function reply(wantsJson, status, body, base = 'https://www.eflapydigital.com') {
  if (wantsJson) {
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
  // Fallback for browsers without JavaScript: plain redirects, no personal data in the URL.
  if (status === 200) {
    return Response.redirect(new URL(body.qualified ? '/review/thanks/' : '/review/received/', base).toString(), 303);
  }
  const msg = status === 429 ? body.message : 'Please go back and check the form. Every field is required.';
  return new Response(`<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>Check the form</title><p style="font-family:system-ui;padding:24px">${msg} <a href="/review/">Back to the form</a></p>`, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
