/* Google tag for Google Analytics (GTM-K99WW8HH), loaded as a file so the site's security policy can stay strict. */
(function () {
  var w = window;
  w.dataLayer = w.dataLayer || [];
  function gtag() { w.dataLayer.push(arguments); }
  w.gtag = gtag;
  gtag('js', new Date());

  /* Lead event for Google Analytics: once per lead, only on the /review result pages after a real form submit. */
  try {
    var path = location.pathname;
    var onThanks = /^\/review\/thanks\/?$/.test(path);
    var onReceived = /^\/review\/received\/?$/.test(path);
    if (onThanks || onReceived) {
      var ss = w.sessionStorage;
      var leadId = ss.getItem('eflapy_review_lead_id');
      if (leadId && ss.getItem('eflapy_review_ga_fired') !== leadId) {
        ss.setItem('eflapy_review_ga_fired', leadId);
        gtag('event', 'generate_lead', {
          lead_service: ss.getItem('eflapy_review_service') || '',
          lead_qualified: onThanks ? 'yes' : 'no'
        });
      }
    }
  } catch (e) { /* storage blocked: skip the lead event */ }
})();
