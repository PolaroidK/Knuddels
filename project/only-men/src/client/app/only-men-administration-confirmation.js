(function(window, document) {
  var dialog = document.createElement('section'), box = document.createElement('div'), title = document.createElement('h2'), description = document.createElement('p'), cancel = document.createElement('button'), accept = document.createElement('button'), action, previous;
  dialog.className = 'admin-confirmation'; dialog.hidden = true; dialog.id = 'adminActionConfirmation'; dialog.setAttribute('role', 'dialog'); dialog.setAttribute('aria-modal', 'true');
  title.id = 'adminActionTitle'; description.id = 'adminActionDescription'; dialog.setAttribute('aria-labelledby', title.id); dialog.setAttribute('aria-describedby', description.id);
  cancel.type = accept.type = 'button'; cancel.id = 'cancelAdminAction'; accept.id = 'confirmAdminAction'; cancel.textContent = 'Abbrechen'; accept.textContent = 'Bestätigen'; accept.className = 'primary';
  [title, description, cancel, accept].forEach(function(element) { box.appendChild(element); }); dialog.appendChild(box); document.querySelector('.administration').appendChild(dialog);
  function close() { dialog.hidden = true; action = null; if (previous) { previous.focus(); } }
  cancel.onclick = close;
  accept.onclick = function() { var callback = action; close(); if (callback) { callback(); } };
  document.addEventListener('keydown', function(event) {
    if (dialog.hidden) { return; }
    if (event.key === 'Escape') { event.preventDefault(); close(); }
    else if (event.key === 'Tab') { event.preventDefault(); (document.activeElement === cancel ? accept : cancel).focus(); }
  });
  window.OnlyMenAdministrationConfirmation = {
    open: function(heading, text, callback) { previous = document.activeElement; title.textContent = heading; description.textContent = text; action = callback; dialog.hidden = false; cancel.focus(); },
    isOpen: function() { return !dialog.hidden; }
  };
})(window, document);
