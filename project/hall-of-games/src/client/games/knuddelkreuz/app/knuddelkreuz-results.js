// Rendert ausschließlich den persönlichen Abschluss der Knuddelkreuz-Partie.
(function () {
  function byId(id) { return document.getElementById(id); }
  function points(value, dative) { return value + (value === 1 ? ' Punkt' : dative ? ' Punkten' : ' Punkte'); }
  function render(state) { var ranking = state.ranking || [], root = byId('finish-ranking'), leader = ranking.filter(function (entry) { return !entry.resigned && entry.place === 1; })[0], mine = ranking.filter(function (entry) { return state.player && entry.id === state.player.id; })[0];
    root.textContent = '';
    if (state.phase !== 'finished') { byId('finish-title').textContent = 'Du hast aufgegeben'; byId('finish-detail').textContent = 'Dein Ergebnis: ' + points(state.score) + '. Die übrigen Personen spielen weiter.'; return; }
    var tied = ranking.filter(function (entry) { return !entry.resigned && entry.place === 1; }).length > 1;
    if (leader) { byId('finish-title').textContent = tied ? 'Unentschieden' : mine && mine.place === 1 && !mine.resigned ? 'Du gewinnst!' : 'Partie verloren'; }
    byId('finish-detail').textContent = tied ? 'Gleichstand mit ' + points(leader.score, true) + '.' : 'Dein Ergebnis: ' + points(state.score) + ' · ' + state.sheet.misses + (state.sheet.misses === 1 ? ' Fehlwurf' : ' Fehlwürfe');
    ranking.forEach(function (entry) { var line = document.createElement('div'), place = document.createElement('b'), name = document.createElement('span'), score = document.createElement('strong'); line.setAttribute('data-hog-result-row', ''); line.className = 'finish-place' + (state.player && entry.id === state.player.id ? ' mine' : '') + (entry.place === 1 && !entry.resigned ? ' winner' : ''); place.textContent = entry.resigned ? '–' : entry.place + '.'; name.textContent = entry.nick + (entry.resigned ? ' · aufgegeben' : ''); score.textContent = entry.score + ' P'; line.appendChild(place); line.appendChild(name); line.appendChild(score); root.appendChild(line); });
  }
  window.HogCrossResults = { render: render };
}());
