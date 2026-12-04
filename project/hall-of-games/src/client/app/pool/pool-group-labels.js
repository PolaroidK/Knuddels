// Präsentationsnamen für die Billard-Kugelgruppen.
(function () {
  function name(group) { return group === 'voll' ? 'Volle' : group === 'halb' ? 'Halbe' : group === 'nine' ? 'Zielkugel' : group === 'snooker' ? 'Snooker' : 'offen'; }
  window.HogPoolGroupLabels = { name: name };
}());
