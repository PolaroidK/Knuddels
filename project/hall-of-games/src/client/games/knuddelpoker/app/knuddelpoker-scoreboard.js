// Zeichnet die Rundenfolge und die Spielerstände des Knuddelpoker-Tisches.
(function () {
  function el(id) { return document.getElementById(id); }
  function playerCard(entry, state) {
    var row = document.createElement('article'), badge = document.createElement('span'), details = document.createElement('span'), name = document.createElement('strong'), meta = document.createElement('span'), score = document.createElement('b');
    row.className = 'player' + (state.phase === 'active' && entry.id === state.turnId ? ' turn' : '') + (entry.id === state.player.id ? ' you' : '') + (entry.resigned ? ' resigned' : '');
    row.setAttribute('aria-label', entry.nick + (state.phase === 'active' && entry.id === state.turnId ? ', am Zug' : ''));
    badge.className = 'player-mark'; badge.textContent = entry.computer ? 'KI' : entry.nick.slice(0, 1).toUpperCase();
    details.className = 'player-details'; name.textContent = entry.nick; name.title = entry.nick; meta.textContent = entry.resigned || state.phase === 'finished' ? '' : entry.hand ? entry.hand.label : '';
    score.textContent = entry.total; score.setAttribute('aria-label', entry.total + ' Punkte'); details.appendChild(name); details.appendChild(meta); row.appendChild(badge); row.appendChild(details); row.appendChild(score); return row;
  }
  function render(state) {
    var rounds = el('round-track'), players = el('players'), i; rounds.textContent = ''; players.textContent = '';
    el('round').textContent = state.round + ' / ' + state.rounds;
    for (i = 1; i <= state.rounds; i += 1) { var dot = document.createElement('span'); dot.className = i < state.round ? 'complete' : i === state.round ? 'current' : ''; dot.setAttribute('aria-hidden', 'true'); rounds.appendChild(dot); }
    (state.players || []).forEach(function (entry) { players.appendChild(playerCard(entry, state)); });
  }
  window.HogKnuddelpokerScoreboard = { render: render };
}());
