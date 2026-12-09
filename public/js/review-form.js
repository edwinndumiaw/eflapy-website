/* /review lead form: inline validation, POST to /api/lead, then redirect. No form data ever goes in the URL. */
(function () {
  var form = document.getElementById('review-form');
  if (!form) return;

  var AD_SERVICES = ['Google Ads', 'Meta Ads'];
  var KEY_NAME = 'eflapy_review_first_name';
  var KEY_LEAD = 'eflapy_review_lead_id';
  var KEY_SERVICE = 'eflapy_review_service';
  var KEY_QUAL = 'eflapy_review_qualified';

  var submitBtn = document.getElementById('review-submit');
  var statusEl = document.getElementById('form_status');
  var serviceEl = form.elements.service;
  var spendField = document.getElementById('spend_field');
  var spendEl = form.elements.spend;
  var btnText = submitBtn.textContent;

  // Hidden tracking fields from the page URL
  try {
    var params = new URLSearchParams(window.location.search);
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid'].forEach(function (k) {
      if (form.elements[k]) form.elements[k].value = (params.get(k) || '').slice(0, 300);
    });
    form.elements.page_url.value = window.location.href.slice(0, 1000);
  } catch (e) { /* older browsers: fields stay empty */ }

  function store(key, value) { try { sessionStorage.setItem(key, value); } catch (e) {} }

  function toggleSpend() {
    var show = AD_SERVICES.indexOf(serviceEl.value) !== -1;
    spendField.hidden = !show;
    spendEl.required = show;
    if (!show) { spendEl.value = ''; setError('spend', ''); }
  }
  serviceEl.addEventListener('change', toggleSpend);
  toggleSpend();

  function normalisePhone(raw) {
    var v = (raw || '').replace(/[\s().-]/g, '');
    if (/^00\d/.test(v)) v = '+' + v.slice(2);
    if (/^0\d{9}$/.test(v)) v = '+254' + v.slice(1);
    if (/^[17]\d{8}$/.test(v)) v = '+254' + v;
    return v;
  }

  var rules = {
    first_name: function (v) { return v.trim() ? '' : 'Enter your first name.'; },
    last_name: function (v) { return v.trim() ? '' : 'Enter your last name.'; },
    phone: function (v) {
      var p = normalisePhone(v);
      if (!p || p === '+254') return 'Enter your phone number.';
      return /^\+[1-9]\d{7,14}$/.test(p) ? '' : 'Enter a valid phone number with the country code, for example +254 712 345678.';
    },
    email: function (v) {
      if (!v.trim()) return 'Enter your email address.';
      return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? '' : 'Enter a valid email address, for example name@company.com.';
    },
    company: function (v) { return v.trim() ? '' : 'Enter your company name.'; },
    job_title: function (v) { return v.trim() ? '' : 'Enter your job title.'; },
    role: function (v) { return v ? '' : 'Choose your role in this decision.'; },
    service: function (v) { return v ? '' : 'Choose the service you need.'; },
    spend: function (v) {
      if (AD_SERVICES.indexOf(serviceEl.value) === -1) return '';
      return v ? '' : 'Choose your monthly ad spend.';
    },
    consent: function () { return form.elements.consent.checked ? '' : 'Tick the box so we can contact you about your enquiry.'; }
  };

  function setError(name, msg) {
    var el = form.elements[name];
    var err = document.getElementById(name + '_error');
    if (err) err.textContent = msg;
    if (el) { if (msg) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid'); }
  }

  function validateField(name) {
    var el = form.elements[name];
    var msg = rules[name](el.type === 'checkbox' ? '' : el.value);
    setError(name, msg);
    return msg;
  }

  Object.keys(rules).forEach(function (name) {
    var el = form.elements[name];
    var evt = (el.tagName === 'SELECT' || el.type === 'checkbox') ? 'change' : 'blur';
    el.addEventListener(evt, function () { validateField(name); });
    el.addEventListener('input', function () { if (el.getAttribute('aria-invalid') === 'true') validateField(name); });
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    statusEl.textContent = '';
    var firstBad = null;
    Object.keys(rules).forEach(function (name) {
      if (validateField(name) && !firstBad) firstBad = form.elements[name];
    });
    if (firstBad) { firstBad.focus(); return; }

    var data = {};
    new FormData(form).forEach(function (value, key) { data[key] = String(value); });
    data.phone = normalisePhone(data.phone);
    data.consent = form.elements.consent.checked ? 'yes' : '';

    submitBtn.disabled = true;
    submitBtn.textContent = 'Sending';

    fetch('/api/lead', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(data),
      credentials: 'same-origin'
    })
      .then(function (res) { return res.json().then(function (body) { return { status: res.status, body: body }; }); })
      .then(function (r) {
        if (r.status === 200 && r.body && r.body.ok) {
          store(KEY_NAME, data.first_name.trim().slice(0, 60));
          store(KEY_LEAD, r.body.leadId || '');
          store(KEY_SERVICE, data.service);
          store(KEY_QUAL, r.body.qualified ? 'yes' : 'no');
          window.location.assign(r.body.qualified ? '/review/thanks/' : '/review/received/');
          return;
        }
        if (r.body && r.body.errors) {
          var first = null;
          Object.keys(r.body.errors).forEach(function (name) {
            setError(name, r.body.errors[name]);
            if (!first && form.elements[name]) first = form.elements[name];
          });
          if (first) first.focus();
        }
        statusEl.textContent = (r.body && r.body.message) || 'We could not send your request. Please check the form and try again.';
        submitBtn.disabled = false;
        submitBtn.textContent = btnText;
      })
      .catch(function () {
        statusEl.textContent = 'We could not send your request. Check your connection and try again, or email edwin@eflapydigital.com.';
        submitBtn.disabled = false;
        submitBtn.textContent = btnText;
      });
  });
})();
