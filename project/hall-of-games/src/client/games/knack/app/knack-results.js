// Genau eine Ergebnisfläche auf dem Tisch, mit getrennten Runden- und Partiebegriffen.
(function () {
  function node(tag, text, className) { var entry = document.createElement(tag); if (text) { entry.textContent = text; } if (className) { entry.className = className; } return entry; }
  function render(state) {
    var root = node('section', '', 'knack-result'), result = state.result || {}, finished = state.phase === 'finished', winner = state.players.filter(function (entry) { return entry.id === state.winnerId; })[0], actor = state.players.filter(function (entry) { return entry.id === result.actor; })[0];
    root.id = 'reveal'; root.setAttribute('role', 'status'); root.setAttribute('aria-label', finished ? 'Partieergebnis' : 'Rundenauswertung');
    root.appendChild(node('p', finished ? 'PARTIEERGEBNIS' : 'RUNDE ' + state.round + ' · AUFGEDECKT', 'result-eyebrow'));
    root.appendChild(node('h2', state.personalExit ? state.player.resigned ? 'Du hast aufgegeben' : 'Du bist ausgeschieden' : finished ? winner ? winner.nick + ' gewinnt!' : 'Unentschieden' : result.kind === 'resign' ? (actor ? actor.nick : 'Eine Person') + ' gibt auf' : result.instant ? '31 · Sofortgewinn' : 'Die Runde ist gewertet'));
    if (finished && winner) { var figure = node('img', '', 'winner-figure'); figure.src = HogKnackCards.asset('../../assets/figures/full/knuddel-' + winner.colour + '.png'); figure.alt = ''; root.appendChild(figure); }
    if (state.personalExit) { root.appendChild(node('p', 'Deine Partie ist beendet. Die anderen spielen weiter.', 'result-reason')); }
    else if (result.kind === 'resign' && finished) { root.appendChild(node('p', (actor ? actor.nick : 'Eine Person') + ' hat aufgegeben.', 'result-reason')); }
    (state.revealed || []).forEach(function (entry) {
      var player = state.players.filter(function (item) { return item.id === entry.id; })[0], loser = (result.losers || []).indexOf(entry.id) >= 0, row = node('div', '', 'result-row' + (loser ? ' lowest' : '') + (entry.id === state.winnerId ? ' overall-winner' : '')), cards = node('div', '', 'result-cards'), text;
      row.setAttribute('data-hog-result-row', '');
      row.appendChild(node('strong', entry.nick)); row.appendChild(node('b', String(entry.value).replace('.', ',') + ' Punkte', 'result-value'));
      entry.hand.forEach(function (card) { cards.appendChild(HogKnackCards.card(card, false, false, function () {})); }); row.appendChild(cards);
      text = loser ? player.eliminated ? 'Ausgeschieden' : player.swimming ? 'Kein Leben mehr · schwimmt' : '−1 Leben · noch ' + player.lives : result.winner === entry.id ? '31 Punkte · kein Lebensverlust' : 'Kein Lebensverlust';
      row.appendChild(node('span', text)); root.appendChild(row);
    });
    if (!finished) { root.appendChild(node('p', 'Die nächste Runde wird ausgeteilt …', 'result-next')); }
    document.getElementById('table').parentNode.appendChild(root);
    HogBoardResult.create({ board: document.getElementById('table').parentNode, content: root, actions: [document.getElementById('replay')] });
  }
  window.HogKnackResults = { render: render };
}());
