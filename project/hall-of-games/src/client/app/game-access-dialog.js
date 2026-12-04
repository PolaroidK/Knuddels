// Eigene Bestätigung, da native confirm-Dialoge im Knuddels-Frame gesperrt sind.
window.HogAccessConfirm = function (title, detail, label, action) {
  var previous = document.activeElement, layer = document.getElementById('access-confirm'), panel = document.createElement('section'), heading = document.createElement('h2'), text = document.createElement('p'), actions = document.createElement('div'), cancel = document.createElement('button'), accept = document.createElement('button');
  if (!layer.hidden) { return; }
  panel.className = 'confirm-panel'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true'); panel.setAttribute('aria-labelledby', 'confirm-heading'); panel.setAttribute('aria-describedby', 'confirm-detail');
  heading.id = 'confirm-heading'; heading.textContent = title; text.id = 'confirm-detail'; text.textContent = detail; actions.className = 'confirm-actions'; cancel.textContent = title === 'Verwaltung schließen?' ? 'Weiter bearbeiten' : 'Abbrechen'; accept.textContent = label; accept.className = 'danger-solid'; cancel.type = accept.type = 'button';
  function close() { layer.hidden = true; layer.textContent = ''; layer.onkeydown = null; if (previous && previous.isConnected) { previous.focus(); } }
  cancel.addEventListener('click', close); accept.addEventListener('click', function () { close(); action(); });
  layer.onkeydown = function (event) { if (event.key === 'Escape') { event.preventDefault(); close(); } if (event.key === 'Tab') { event.preventDefault(); (document.activeElement === cancel ? accept : cancel).focus(); } };
  actions.appendChild(cancel); actions.appendChild(accept); panel.appendChild(heading); panel.appendChild(text); panel.appendChild(actions); layer.appendChild(panel); layer.hidden = false; cancel.focus();
};
