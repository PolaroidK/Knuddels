// Bezieht Regeln aus dem Spielpaket und zeigt sie nur auf Abruf.
(function () {
  var page = window.Client && Client.pageData || {}, rules = page.rules;
  function open(trigger) {
    var modal = document.createElement('section'), panel = document.createElement('article'), close = document.createElement('button');
    function paragraph(text, tag) { var node = document.createElement(tag || 'p'); node.textContent = text; panel.appendChild(node); }
    function dismiss() { modal.remove(); trigger.focus(); }
    modal.className = 'hog-game-help'; modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true'); modal.setAttribute('aria-label', 'Spielregeln');
    panel.className = 'hog-game-help-panel'; panel.tabIndex = -1;
    close.type = 'button'; close.className = 'hog-game-help-close'; close.textContent = 'Schließen'; close.onclick = dismiss;
    panel.appendChild(close); paragraph('Spielregeln', 'h2');
    if (typeof rules === 'string') { paragraph(rules); } else {
      if (rules.intro) { paragraph(rules.intro); }
      (rules.sections || []).forEach(function (section) { paragraph(section.title, 'h3'); paragraph(section.text); });
    }
    modal.onclick = function (event) { if (event.target === modal) { dismiss(); } };
    modal.onkeydown = function (event) { if (event.key === 'Escape') { dismiss(); } if (event.key === 'Tab') { event.preventDefault(); close.focus(); } };
    modal.appendChild(panel); (trigger.closest('[data-game-dialog-host]') || document.body).appendChild(modal); close.focus();
  }
  var slot = document.getElementById('version'), button;
  if (!rules || !slot) { return; }
  slot.textContent = ''; slot.classList.add('hog-game-help-slot');
  button = document.createElement('button'); button.type = 'button'; button.className = 'hog-game-help-button'; button.textContent = 'Regeln';
  button.setAttribute('aria-haspopup', 'dialog'); button.onclick = function () { open(button); }; slot.appendChild(button);
}());
