// Sichtbarer Abschlusszustand für eine bestätigte Billard-Aufgabe.
(function () {
  function attach(button, send, update, show) {
    var pending = false;
    HogResignConfirmation.attach(button, function () {
      if (!send()) { show('Aufgeben konnte nicht gesendet werden.'); return; }
      pending = true;
      show('Partie wird aufgegeben …');
      update();
    });
    return { isPending: function () { return pending; }, reset: function () { pending = false; } };
  }
  window.HogPoolResign = { attach: attach };
}());
