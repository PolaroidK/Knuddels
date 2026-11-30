// Gibt einer Warnung über die laufende Sitzung Vorrang vor normalen Zughinweisen.
(function () {
  function critical(state) {
    var text = state && typeof state.notice === 'string' ? state.notice : '';
    return state && state.phase !== 'finished' && /Hall of Games (?:startet gleich neu|wird gerade aktualisiert)/i.test(text) ? text : '';
  }
  window.HogGameNotice = { critical: critical };
}());
