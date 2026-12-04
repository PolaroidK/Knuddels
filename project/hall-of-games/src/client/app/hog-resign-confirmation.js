// Einheitliche, sofort sichtbare Sicherheitsabfrage für Spielaufgaben.
(function () {
  function style() {
    var node;
    if (document.getElementById('hog-resign-confirmation-style')) { return; }
    node = document.createElement('style'); node.id = 'hog-resign-confirmation-style';
    node.textContent = '.hog-resign-confirm{border-color:#e28f86!important;color:#fff0e8!important;background:#7b2732!important}.hog-resign-cancel{margin-left:6px;border:1px solid #d5c28c!important;border-radius:8px;padding:7px 11px;color:#fff2c8!important;background:#27364a!important;font:inherit;font-weight:800;cursor:pointer}';
    document.head.appendChild(node);
  }
  function attach(button, confirm) {
    var armed = false, cancel, original = button.textContent, timer;
    function reset() {
      armed = false; window.clearTimeout(timer); button.textContent = original; button.classList.remove('hog-resign-confirm');
      if (cancel) { cancel.remove(); cancel = null; }
    }
    function arm() {
      armed = true; original = button.textContent || 'Aufgeben'; button.textContent = 'Wirklich aufgeben?'; button.classList.add('hog-resign-confirm');
      cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'hog-resign-cancel'; cancel.textContent = 'Abbrechen'; cancel.onclick = reset; button.insertAdjacentElement('afterend', cancel);
      timer = window.setTimeout(reset, 5000);
    }
    style();
    button.addEventListener('click', function () {
      if (button.disabled || button.hidden) { return; }
      if (!armed) { arm(); return; }
      reset(); confirm();
    });
    return { reset: reset };
  }
  window.HogResignConfirmation = { attach: attach };
}());
