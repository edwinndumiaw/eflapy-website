/*
  Meta Pixel for the /review ad landing pages only.
  The Pixel ID comes from PIXEL_ID in src/config.ts (passed as data-pixel-id).
  landing:  PageView
  thanks:   PageView and Lead (once per lead, eventID = lead ID). Nothing fires without a lead ID.
  received: PageView only, never Lead
*/
(function () {
  var script = document.currentScript;
  if (!script) return;
  var pixelId = script.getAttribute('data-pixel-id');
  var page = script.getAttribute('data-page');
  if (!pixelId || !/^\d{6,20}$/.test(pixelId)) return;

  function get(key) { try { return sessionStorage.getItem(key) || ''; } catch (e) { return ''; } }
  function set(key, value) { try { sessionStorage.setItem(key, value); } catch (e) {} }

  var leadId = get('eflapy_review_lead_id');
  if (page === 'thanks' && (!leadId || get('eflapy_review_qualified') !== 'yes')) return;

  /* Standard Meta Pixel base code */
  !function (f, b, e, v, n, t, s) {
    if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
    if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = [];
    t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
  }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');

  window.fbq('init', pixelId);
  window.fbq('track', 'PageView');

  if (page === 'thanks') {
    var firedKey = 'eflapy_review_lead_fired';
    if (get(firedKey) === leadId) return; // already sent for this lead, e.g. on refresh
    window.fbq('track', 'Lead', { content_name: get('eflapy_review_service') }, { eventID: leadId });
    set(firedKey, leadId);
  }
})();
