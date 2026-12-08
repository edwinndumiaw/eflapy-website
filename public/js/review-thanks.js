/* Thank you pages: greet the lead by first name from session storage. Nothing is read from the URL. */
(function () {
  var h1 = document.querySelector('[data-greeting]');
  if (!h1) return;
  var name = '';
  try { name = (sessionStorage.getItem('eflapy_review_first_name') || '').trim(); } catch (e) {}
  if (!name) return;
  h1.textContent = h1.textContent.replace(/^Thanks\./, 'Thanks, ' + name + '.');
})();
