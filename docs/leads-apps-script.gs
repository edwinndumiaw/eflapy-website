/**
 * Eflapy Digital: /review leads to Google Sheets and email
 * =========================================================
 *
 * What this does
 *   The website form at eflapydigital.com/review sends each lead here.
 *   This script checks a shared secret, adds a row to the "Leads" tab of your Google Sheet,
 *   and emails edwin@eflapydigital.com with the details.
 *
 * Setup (about 10 minutes, no coding needed)
 *
 *   1. Create the sheet
 *      Go to sheets.google.com and create a blank spreadsheet. Name it "Eflapy Review Leads".
 *      You do not need to create the Leads tab or the headings. The script does that on the first lead.
 *
 *   2. Open the script editor
 *      In the sheet, click Extensions, then Apps Script. A new tab opens with some sample code.
 *      Delete everything in the editor, paste this whole file in, and click the Save icon.
 *
 *   3. Choose your secret
 *      Make up a long random password, for example 40 letters and numbers. Keep it somewhere safe.
 *      In the Apps Script tab, click Project Settings (the gear icon on the left), scroll to
 *      Script Properties, click Add script property, and enter:
 *        Property: LEADS_SECRET
 *        Value:    your long random password
 *      Click Save script properties.
 *
 *   4. Check that it works (optional but recommended)
 *      Go back to the Editor (the <> icon). In the function list at the top choose testSetup, then click Run.
 *      Google asks for permission the first time: click Review permissions, choose your account,
 *      click Advanced, then Go to (your project), then Allow. It needs permission to edit this sheet and
 *      to send email as you. A test row appears in the Leads tab and a test email arrives. Delete the test row.
 *
 *   5. Publish it as a web app
 *      Click Deploy (top right), then New deployment. Click the gear next to Select type and choose Web app.
 *        Description:     Review leads
 *        Execute as:      Me
 *        Who has access:  Anyone
 *      Click Deploy. Copy the Web app URL. It ends in /exec.
 *      ("Anyone" is needed so the website can reach it. Without the secret, nobody can add rows.)
 *
 *   6. Connect the website
 *      In Cloudflare, open Workers and Pages, then your site, then Settings, then Variables and Secrets.
 *      Add two variables for Production (and Preview if you want to test on a preview link):
 *        LEADS_WEBHOOK_URL = the Web app URL from step 5
 *        LEADS_SECRET      = the same password as step 3 (choose type Secret)
 *      Redeploy the site so the new values take effect.
 *
 *   If you change this script later, use Deploy, then Manage deployments, then the pencil icon,
 *   choose Version: New version, and click Deploy. The URL stays the same.
 */

var SHEET_NAME = 'Leads';
var NOTIFY_EMAIL = 'edwin@eflapydigital.com';
var TIMEZONE = 'Africa/Nairobi';
var HEADERS = [
  'Timestamp (Nairobi time)', 'Lead ID', 'First name', 'Last name', 'Phone', 'Email', 'Company',
  'Service', 'Monthly ad spend', 'Qualified', 'UTM source', 'UTM medium', 'UTM campaign',
  'UTM content', 'UTM term', 'fbclid', 'Page URL', 'Job title', 'Role'
];

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var expected = PropertiesService.getScriptProperties().getProperty('LEADS_SECRET');
    if (!expected || body.secret !== expected) {
      return json_({ ok: false, error: 'unauthorised' });
    }
    var lead = body.lead || {};
    if (!lead.leadId) return json_({ ok: false, error: 'missing lead' });
    saveAndNotify_(lead);
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: 'server error' });
  }
}

function saveAndNotify_(lead) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheet = getSheet_();
    var timestamp = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
    sheet.appendRow([
      timestamp,
      lead.leadId,
      text_(lead.firstName),
      text_(lead.lastName),
      text_(lead.phone),
      text_(lead.email),
      text_(lead.company),
      text_(lead.service),
      text_(lead.spend),
      lead.qualified === 'Yes' ? 'Yes' : 'No',
      text_(lead.utmSource),
      text_(lead.utmMedium),
      text_(lead.utmCampaign),
      text_(lead.utmContent),
      text_(lead.utmTerm),
      text_(lead.fbclid),
      text_(lead.pageUrl),
      text_(lead.jobTitle),
      text_(lead.role)
    ]);
  } finally {
    lock.releaseLock();
  }

  var qualifiedText = lead.qualified === 'Yes' ? 'qualified' : 'not qualified';
  var subject = 'New lead: ' + plain_(lead.company) + ', ' + plain_(lead.service) + ', ' + qualifiedText;
  var lines = [
    'A new lead came in from eflapydigital.com/review.',
    '',
    'Lead ID: ' + plain_(lead.leadId),
    'Name: ' + plain_(lead.firstName) + ' ' + plain_(lead.lastName),
    'Phone: ' + plain_(lead.phone),
    'Email: ' + plain_(lead.email),
    'Company: ' + plain_(lead.company),
    'Job title: ' + plain_(lead.jobTitle),
    'Role: ' + plain_(lead.role),
    'Service: ' + plain_(lead.service),
    'Monthly ad spend: ' + (plain_(lead.spend) || 'Not asked'),
    'Qualified: ' + (lead.qualified === 'Yes' ? 'Yes' : 'No'),
    '',
    'UTM source: ' + plain_(lead.utmSource),
    'UTM medium: ' + plain_(lead.utmMedium),
    'UTM campaign: ' + plain_(lead.utmCampaign),
    'UTM content: ' + plain_(lead.utmContent),
    'UTM term: ' + plain_(lead.utmTerm),
    'fbclid: ' + plain_(lead.fbclid),
    'Page URL: ' + plain_(lead.pageUrl)
  ];
  MailApp.sendEmail({
    to: NOTIFY_EMAIL,
    subject: subject,
    body: lines.join('\n'),
    replyTo: isEmail_(lead.email) ? lead.email : NOTIFY_EMAIL
  });
}

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) sheet.appendRow(HEADERS);
  if (sheet.getRange(1, HEADERS.length).getValue() !== HEADERS[HEADERS.length - 1]) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
  }
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
  return sheet;
}

/* Store values as plain text so phone numbers keep their + and nothing runs as a formula. */
function text_(value) {
  var v = plain_(value);
  return v ? "'" + v : '';
}

function plain_(value) {
  return String(value == null ? '' : value).replace(/[\r\n\t]+/g, ' ').trim().slice(0, 1000);
}

function isEmail_(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || ''));
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* Run this once from the editor to check the sheet and email work (step 4). */
function testSetup() {
  saveAndNotify_({
    leadId: 'TEST' + new Date().getTime(),
    firstName: 'Test', lastName: 'Lead', phone: '+254700000000', email: NOTIFY_EMAIL,
    company: 'Test Company', jobTitle: 'Director', role: 'I make the decision', service: 'Google Ads', spend: 'KES 50,000 to 150,000', qualified: 'Yes',
    utmSource: 'test', utmMedium: '', utmCampaign: '', utmContent: '', utmTerm: '', fbclid: '',
    pageUrl: 'https://www.eflapydigital.com/review/'
  });
}
