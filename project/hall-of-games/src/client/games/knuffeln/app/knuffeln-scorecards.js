(function () {
  var selectedPlayerId = null;
  function scoreRow(state, player, category, onScore, enabled) {
    var button = document.createElement('button'), spacer = document.createElement('span'), score = document.createElement('b');
    var value = player.card[category.id], ownTurn = enabled && state.phase === 'active' && state.turn === 'you' && player.id === state.player.id && state.rolls > 0;
    var candidate = ownTurn ? state.candidates[category.id] : undefined;
    button.type = 'button'; button.className = 'score-row' + (ownTurn && value === null && candidate > 0 ? ' can-score' : '');
    button.disabled = value !== null || !ownTurn;
    button.setAttribute('aria-label', player.nick + ', ' + category.label + ': ' + (value !== null ? value : candidate === undefined ? 'noch offen' : candidate + (candidate === 1 ? ' Punkt' : ' Punkte')));
    spacer.className = 'score-value-spacer'; score.textContent = value !== null ? value : candidate === undefined ? '–' : candidate;
    button.appendChild(spacer); button.appendChild(score);
    button.addEventListener('click', function () { if (!button.disabled && candidate !== undefined) { onScore(category.id); } });
    return button;
  }
  function summary(label, value) {
    var row = document.createElement('div'), spacer = document.createElement('span'), score = document.createElement('b');
    row.className = 'score-row score-summary'; row.setAttribute('aria-label', label + ': ' + value);
    spacer.className = 'score-value-spacer'; score.textContent = value; row.appendChild(spacer); row.appendChild(score); return row;
  }
  function card(state, player, onScore, enabled) {
    var root = document.createElement('article'), header = document.createElement('header'), upper = document.createElement('div'), lower = document.createElement('div'), footer = document.createElement('footer');
    var active = state.phase === 'active' && state.turnId === player.id, result = player.result || { upper: 0, bonus: 0, total: 0 };
    var lowerTotal = state.categories.filter(function (category) { return category.group === 'Unten'; }).reduce(function (total, category) { return total + (player.card[category.id] || 0); }, 0);
    root.className = 'scorecard' + (active ? ' turn' : ''); root.setAttribute('data-player-id', player.id);
    root.setAttribute('aria-label', player.nick + ', Wertungsblock' + (active ? ', am Zug' : ''));
    upper.className = 'score-section score-section-upper'; lower.className = 'score-section score-section-lower';
    state.categories.forEach(function (category) { (category.group === 'Oben' ? upper : lower).appendChild(scoreRow(state, player, category, onScore, enabled)); });
    upper.appendChild(summary('Punkte oben', result.upper)); upper.appendChild(summary('Bonus ab 63', result.bonus)); upper.appendChild(summary('Gesamtpunkte oben', result.upper + result.bonus));
    lower.appendChild(summary('Punkte Unten', lowerTotal)); lower.appendChild(summary('Gesamtpunkte', result.total));
    footer.textContent = player.nick; footer.title = player.nick;
    root.appendChild(header); root.appendChild(upper); root.appendChild(lower); root.appendChild(footer); return root;
  }
  function selectPlayer(root, playerId) {
    selectedPlayerId = playerId; root.scrollTop = 0;
    Array.prototype.forEach.call(root.querySelectorAll('.scorecard'), function (item) { item.classList.toggle('selected', item.getAttribute('data-player-id') === playerId); });
    Array.prototype.forEach.call(root.querySelectorAll('.mobile-player-tab'), function (item) { item.setAttribute('aria-pressed', String(item.getAttribute('data-player-id') === playerId)); });
  }
  function swipePlayer(root, direction) {
    var tabs = root.querySelectorAll('.mobile-player-tab'), index = 0;
    Array.prototype.forEach.call(tabs, function (tab, at) { if (tab.getAttribute('data-player-id') === selectedPlayerId) { index = at; } });
    if (tabs.length > 1) { selectPlayer(root, tabs[(index + direction + tabs.length) % tabs.length].getAttribute('data-player-id')); }
  }
  window.HogKnuffelnScorecards = { render: function (root, state, onScore, options) {
    var players = (state.players || []).slice(), tabs = document.createElement('nav'), enabled = !options || options.canScore !== false;
    players.sort(function (left, right) { return left.id === state.player.id ? -1 : right.id === state.player.id ? 1 : 0; });
    if (!selectedPlayerId || !players.some(function (player) { return player.id === selectedPlayerId; })) { selectedPlayerId = state.player.id; }
    if (!root.dataset.swipeReady) {
      var touchStart = null;
      root.addEventListener('touchstart', function (event) { var touch = event.changedTouches[0]; touchStart = { x: touch.clientX, y: touch.clientY }; }, { passive: true });
      root.addEventListener('touchend', function (event) {
        if (!touchStart) { return; }
        var touch = event.changedTouches[0], dx = touch.clientX - touchStart.x, dy = touch.clientY - touchStart.y;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.25) { swipePlayer(root, dx < 0 ? 1 : -1); }
        touchStart = null;
      }, { passive: true }); root.dataset.swipeReady = 'true';
    }
    root.textContent = ''; tabs.className = 'mobile-player-tabs'; tabs.setAttribute('aria-label', 'Wertungsblatt auswählen');
    players.forEach(function (player) {
      var button = document.createElement('button'), item = card(state, player, onScore, enabled), active = state.phase === 'active' && state.turnId === player.id;
      button.type = 'button'; button.className = 'mobile-player-tab' + (active ? ' is-active' : '');
      button.textContent = player.nick; button.title = player.nick + (active ? ' · am Zug' : '');
      button.setAttribute('data-player-id', player.id); button.setAttribute('aria-label', button.title);
      button.setAttribute('aria-pressed', String(player.id === selectedPlayerId));
      button.addEventListener('click', function () { selectPlayer(root, player.id); });
      item.classList.toggle('selected', player.id === selectedPlayerId); tabs.appendChild(button); root.appendChild(item);
    });
    root.insertBefore(tabs, root.firstChild);
  } };
}());
