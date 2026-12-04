// Lokale Suche und Statusfilter ohne zusätzliche Serveranfragen.
window.HogAccessGames = {
  render: function (root, state, tools) {
    var node = tools.node, entries = state.games || [], free = entries.filter(function (game) { return !game.locked; }).length, summary = node('div', undefined, 'summary'), toolbar = node('div', undefined, 'games-toolbar'), label = node('label', 'Spiele suchen', 'search-label'), search = node('input'), filters = node('div', undefined, 'filters'), list = node('section', undefined, 'game-list'), count = node('p', '', 'hint');
    root.appendChild(node('h2', 'Spielzugang', 'section-heading')); summary.appendChild(node('strong', free + ' verfügbar')); summary.appendChild(node('span', entries.length - free + ' gesperrt · ' + entries.length + ' Spiele')); root.appendChild(summary); root.appendChild(node('p', 'Sperrungen betreffen neue Partien sofort. Laufende Partien bleiben erhalten.', 'hint'));
    search.type = 'search'; search.name = 'game-search'; search.placeholder = 'Name oder ID'; search.value = state.gameSearch || ''; label.appendChild(search); toolbar.appendChild(label);
    function draw() {
      var query = String(state.gameSearch || '').toLocaleLowerCase('de-DE'), shown = entries.filter(function (game) { return (game.title + ' ' + game.number).toLocaleLowerCase('de-DE').indexOf(query) >= 0 && (state.gameFilter === 'locked' ? game.locked : state.gameFilter === 'open' ? !game.locked : true); });
      list.textContent = ''; filters.textContent = '';
      [['all', 'Alle'], ['open', 'Verfügbar'], ['locked', 'Gesperrt']].forEach(function (filter) { var control = tools.button(filter[1], function () { state.gameFilter = filter[0]; draw(); }, 'period-tab' + ((state.gameFilter || 'all') === filter[0] ? ' active' : '')); control.setAttribute('aria-pressed', String((state.gameFilter || 'all') === filter[0])); filters.appendChild(control); });
      shown.forEach(function (game) {
        var row = node('article', undefined, game.locked ? 'locked' : 'open'), heading = node('div', undefined, 'game-meta'); heading.appendChild(node('strong', game.title)); heading.appendChild(node('span', 'ID ' + game.number, 'game-id')); row.appendChild(heading); row.appendChild(node('span', game.locked ? 'Gesperrt' : 'Verfügbar', 'status'));
        row.appendChild(tools.button(game.locked ? 'Freigeben' : 'Sperren', function () { tools.send('hog:access:set', { gameId: game.id, locked: !game.locked }); }, game.locked ? 'primary' : 'danger', tools.busy && tools.busy())); list.appendChild(row);
      });
      count.textContent = shown.length + ' von ' + entries.length + ' Spielen'; if (!shown.length) { list.appendChild(node('p', 'Keine Spiele gefunden. Passe Suche oder Filter an.', 'empty')); } if (tools.changed) { tools.changed(); }
    }
    search.addEventListener('input', function () { state.gameSearch = search.value; draw(); }); toolbar.appendChild(filters); root.appendChild(toolbar); root.appendChild(count); root.appendChild(list); draw();
  }
};
