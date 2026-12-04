// Ordnet die aktuelle Kartenaktion, Sonderentscheidung und dringende Meldung.
(function () {
  function colourName(value) { return { red: 'Rot', yellow: 'Gelb', blue: 'Blau', green: 'Grün', wild: 'Farbwahl' }[value] || ''; }
  function message(state, options) {
    var warning, action;
    if (!state || state.phase === 'finished') { return ''; }
    if (options.error) { return options.error; }
    warning = window.HogGameNotice && HogGameNotice.critical(state); if (warning) { return warning; }
    if (options.colour) { return 'Farbe wählen'; }
    if (options.busy) { return 'Karte wird gelegt'; }
    if (options.waiting) { return 'Aktion wird bestätigt …'; }
    if (state.legal.call) { return 'Eine Karte übrig · Knuddel rufen'; }
    if (options.catchAvailable) { return 'Knuddel-Ruf vergessen · jetzt erwischen'; }
    if (/erwischt|Strafe/i.test(state.notice || '')) { return state.notice + (/erwischt/i.test(state.notice) ? ' · 2 Strafkarten' : ''); }
    if (state.turn !== 'you') { return state.opponent.nick + ' ist am Zug'; }
    if (state.pendingDraw) { return state.legal.cards.length ? 'Kontern oder ' + state.pendingDraw + ' Karten ziehen' : state.pendingDraw + ' Karten ziehen'; }
    action = state.legal.cards.length ? 'Karte ablegen oder ziehen' : 'Karte ziehen';
    if (/zieht \d+ Karten?/i.test(state.notice || '')) { return state.notice + ' · ' + action; }
    return action;
  }
  window.HogKnunoInformation = { colourName: colourName, message: message };
}());
