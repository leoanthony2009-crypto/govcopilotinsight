// Weekly policy briefing: print and copy-link buttons.
// The buttons are hidden in the page and shown here, so nothing is offered that cannot work.
document.addEventListener('DOMContentLoaded', function () {
  document.querySelectorAll('[data-print]').forEach(function (b) { b.hidden = false; b.addEventListener('click', function () { window.print(); }); });
  document.querySelectorAll('[data-copy]').forEach(function (b) {
    if (!navigator.clipboard) return; b.hidden = false;
    b.addEventListener('click', function () { var s = b.parentNode.querySelector('.pcopied');
      navigator.clipboard.writeText(b.getAttribute('data-copy')).then(function () { s.textContent = 'Link copied.'; }, function () { s.textContent = 'Could not copy. The address is in the address bar.'; }); });
  });
});
