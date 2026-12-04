// Priorisiert Handlungsanzeige, Punktefakten und die einmalige Auswertung am Tisch.
(function () {
  var eventTimer = null;
  function el(id) { return document.getElementById(id); }
  function points(values) { return Number(values || 0).toLocaleString('de-DE'); }
  function finishText(state) {
    if (state.personalExit) { return 'Du hast aufgegeben. Die anderen spielen weiter.'; }
    var winner = (state.ranking || []).filter(function (entry) { return !entry.resigned && entry.id === state.winnerId; })[0];
    if (!winner) { return 'Unentschieden'; }
    return (winner.id === state.player.id ? 'Du gewinnst' : winner.nick + ' gewinnt') + ' · ' + points(winner.total) + ' Punkte' + (state.finishReason === 'resigned' ? ' nach Aufgabe' : '');
  }
  function eventText(next, previous) {
    var notice = String(next.notice || '');
    if (next.phase === 'finished') { return finishText(next); }
    if (/^Knuddelzehn!| gibt auf\.| hat die Partie verlassen\.|Timeout|abgebrochen/i.test(notice)) { return notice; }
    return previous && next.turnId !== previous.turnId && /sichert/i.test(notice) ? notice : '';
  }
  function update(state, selection, flags) {
    var own = state.phase === 'active' && state.turn === 'you', final = state.phase === 'finished', chosen = HogKnuddelzehnInteractions.points((state.currentDice || []).filter(function (_, index) { return selection.indexOf(index) !== -1; })), hint = '';
    el('selection-label').textContent = final || !selection.length ? '' : chosen ? points(chosen) + ' Punkte gewählt' : '';
    if (!final && el('round-result').hidden) {
      if (flags.error) { hint = flags.error; }
      else if (flags.rolling) { hint = (own ? 'Deine Würfel' : state.turnNick) + ' rollen'; }
      else if (flags.locked) { hint = 'Aktion wird übernommen'; }
      else if (!own) { hint = state.turnNick + ' ist am Zug'; }
      else if (!state.currentDice.length) { hint = 'Würfeln'; }
      else if (selection.length && !chosen) { hint = 'Diese Auswahl zählt nicht'; }
      else { hint = chosen ? 'Weiterwürfeln oder Punkte in die Bank' : 'Punktewürfel wählen'; }
    }
    el('hint').textContent = hint;
  }
  function render(state, previous, flags, selection) {
    var root = el('round-result'), message = flags.rolling ? '' : eventText(state, previous), final = state.phase === 'finished';
    if (eventTimer) { window.clearTimeout(eventTimer); eventTimer = null; }
    root.hidden = !message; root.textContent = message; root.classList.toggle('final-result', final);
    el('target').textContent = points(state.target || 10000);
    el('pot').innerHTML = points(state.pot) + ' <small>Pkt.</small>';
    el('dice-count').textContent = String(state.diceCount || 6);
    el('risk-callout').hidden = final || !state.pot;
    el('risk-note').textContent = final || !state.pot ? '' : 'Bei Fehlwurf verloren';
    if (message && !final) { eventTimer = window.setTimeout(function () { root.hidden = true; root.textContent = ''; update(state, selection, flags); }, 1600); }
    update(state, selection, flags);
  }
  window.HogKnuddelzehnInformation = { render: render, update: update };
}());
