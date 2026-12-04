// Stellt Rundenshowdown und Partiefinale direkt auf dem Würfeltisch dar.
(function () {
  function el(id) { return document.getElementById(id); }
  function playerName(state, id) { var player = (state.players || []).filter(function (entry) { return entry.id === id; })[0]; return player ? player.nick : ''; }
  function finalTitle(state) {
    if (state.personalExit) { return 'Du hast aufgegeben'; }
    var players = (state.ranking || []).filter(function (entry) { return !entry.resigned; }), first = players[0], tied;
    if (!first) { return 'Partie beendet'; }
    tied = players.filter(function (entry) { return entry.total === first.total; });
    if (tied.length > 1) { return 'Unentschieden'; }
    return first.id === state.player.id ? 'Du gewinnst!' : first.nick + ' gewinnt';
  }
  function render(state) {
    var panel = el('event-result'), round = state.phase === 'round-result', finished = state.phase === 'finished', winners;
    panel.hidden = !round && !finished; el('table-zones').hidden = !panel.hidden; el('companion').hidden = !panel.hidden;
    if (panel.hidden) { return; }
    el('event-seal').textContent = finished ? '✦' : '♠';
    el('event-kicker').textContent = state.personalExit ? 'DEINE PARTIE BEENDET' : finished ? 'PARTIE ENTSCHIEDEN' : 'RUNDE ' + state.round + ' ENTSCHIEDEN';
    if (round) {
      winners = (state.roundResult.winners || []).map(function (id) { return playerName(state, id); }).filter(Boolean);
      el('event-title').textContent = winners.join(' & ');
      el('event-copy').textContent = state.roundResult.label + ' · +' + state.roundResult.points + (state.roundResult.points === 1 ? ' Punkt' : ' Punkte');
      el('event-detail').textContent = '';
    } else {
      el('event-title').textContent = finalTitle(state); el('event-copy').textContent = state.personalExit ? 'Die anderen spielen weiter.' : !(state.ranking || []).some(function (entry) { return entry.resigned; }) && state.round >= state.rounds ? 'Alle ' + state.rounds + ' Runden gespielt.' : state.notice || '';
      el('event-detail').textContent = (state.ranking || []).map(function (entry) { return entry.nick + ' · ' + entry.total + ' P'; }).join('   /   ');
    }
  }
  window.HogKnuddelpokerResult = { render: render };
}());
