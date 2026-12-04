// Rendert ausschließlich die Dame-Ansicht und übersetzt Brettklicks in Transportaufrufe.
(function () {
  var state = null, selected = null, board = document.getElementById('board'), grid = null, squares = [], queue = [], transitioning = false;
  var sounds = window.HogGameSounds && window.HogGameSounds.create();
  if (window.HogSound) { window.HogSound.preload(['piece-place', 'piece-capture']); }
  function el(id) { return document.getElementById(id); }
  function legal() { return state && state.phase === 'active' && state.turn === 'you' ? state.legal || [] : []; }
  function movesFrom(square) { return legal().filter(function (move) { return move.from === square; }); }
  function destinations() { return selected === null ? [] : movesFrom(selected).map(function (move) { return move.to; }); }
  function stone(square) { return state.board[square]; }
  function mine(piece) { return piece * state.player.side > 0; }
  function asset(piece) { var colour = mine(piece) ? state.player.colour : state.opponent.colour, king = Math.abs(piece) === 2, path = '../../assets/figures/full/knuddel-' + colour + (king ? '-king' : '') + '.png'; return window.HogAssetUrl ? HogAssetUrl(path) : path; }
  function label(square) { return String.fromCharCode(65 + square % 8) + (8 - Math.floor(square / 8)); }
  function classes(square) { var piece = stone(square), source = movesFrom(square).length, target = destinations().indexOf(square) >= 0, last = state.last || {}; return 'dame-square' + ((Math.floor(square / 8) + square % 8) % 2 ? ' dame-dark' : ' dame-light') + (source ? ' dame-source' : '') + (target ? ' dame-target' : '') + (selected === square ? ' dame-selected' : '') + (last.from === square ? ' dame-last-from' : '') + (last.to === square ? ' dame-last-to' : '') + (piece ? ' dame-occupied' : ''); }
  function paintStone(square) { var piece = stone(square), root = squares[square], item = root.firstChild, own = mine(piece), king = Math.abs(piece) === 2;
    if (!piece) { if (item) { item.remove(); } return; }
    if (!item) { item = document.createElement('img'); item.draggable = false; root.appendChild(item); }
    item.className = 'dame-knuddel' + (king ? ' dame-king' : ''); item.src = asset(piece); item.alt = own ? 'Dein Knuddel' + (king ? ' als Dame' : '') : 'Knuddel von ' + state.opponent.nick + (king ? ' als Dame' : '');
  }
  function renderSquare(square) { var root = squares[square], active = movesFrom(square).length || destinations().indexOf(square) >= 0; root.className = classes(square); root.disabled = transitioning || !active; root.setAttribute('aria-label', label(square) + (active ? ': erlaubter Zug' : '')); paintStone(square); }
  function renderBoard() { squares.forEach(function (entry, square) { renderSquare(square); }); }
  function updateTimer(deadline) { var remaining; el('timer').hidden = !deadline || state.phase === 'finished'; if (!deadline) { el('timer').textContent = ''; return; } remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000)); el('timer').textContent = Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0'); }
  function showNext() {
    var next = queue.shift(), old = state, result, finish;
    if (!next) { transitioning = false; return; }
    if (sounds) { sounds.pause(); }
    transitioning = true; state = next; selected = state.forcedFrom === null ? null : state.forcedFrom; result = state.phase === 'finished' ? (state.winner === 'you' ? 'Du gewinnst!' : state.opponent.nick + ' gewinnt.') : '';
    el('game').hidden = false; el('board-status').hidden = true; el('board-status').textContent = result;
    el('hint').textContent = ''; el('hint').hidden = true; el('turn').hidden = state.phase === 'finished';
    squares.forEach(function (tile) { tile.disabled = true; });
    el('you-name').textContent = state.player.nick; el('opponent-name').textContent = state.opponent.nick; el('you-pieces').textContent = state.player.pieces; el('opponent-pieces').textContent = state.opponent.pieces; el('you-kings').textContent = state.player.kings; el('opponent-kings').textContent = state.opponent.kings;
    el('you-token').src = asset(state.player.side); el('you-token').alt = 'Dein Knuddel'; el('opponent-token').src = asset(-state.player.side); el('opponent-token').alt = state.opponent.nick + 's Knuddel';
    el('turn').textContent = (window.HogGameNotice && HogGameNotice.critical(state)) || (state.phase === 'finished' ? '' : state.turn !== 'you' ? state.opponent.nick + ' zieht' : state.forcedFrom !== null ? 'Mit diesem Knuddel weiterschlagen' : legal().some(function (move) { return move.capture !== null; }) ? 'Schlagen ist Pflicht' : 'Knuddel und Ziel wählen'); el('resign').hidden = state.phase === 'finished'; el('resign').disabled = true; el('replay').hidden = state.phase !== 'finished'; el('replay').disabled = true; updateTimer(state.turnDeadline);
    finish = function () { transitioning = false; renderBoard(); el('resign').disabled = state.phase === 'finished'; el('replay').disabled = false; el('board-status').hidden = !result; if (queue.length) { showNext(); } else if (sounds) { sounds.update({ id: state.id, active: state.phase === 'active', myTurn: state.turn === 'you', deadline: state.turnDeadline, restored: state.restore, outcome: state.phase === 'finished' ? state.winner === 'opponent' ? 'lost' : state.winner === 'you' ? 'won' : '' : '' }); } };
    if (old && window.HogDameMotion) { HogDameMotion.play(board, old, state, finish); } else { finish(); }
  }
  function update(next) { queue.push(next); if (!transitioning) { showNext(); } }
  function choose(square) { var target; if (transitioning) { return; } if (movesFrom(square).length) { selected = selected === square && state.forcedFrom === null ? null : square; renderBoard(); return; } target = movesFrom(selected).filter(function (move) { return move.to === square; })[0]; if (target) { selected = null; HogDameTransport.move(target.from, target.to); } }
  function makeBoard() { var square; grid = document.createElement('div'); grid.className = 'dame-square-grid'; board.appendChild(grid); for (square = 0; square < 64; square += 1) { (function (at) { var tile = document.createElement('button'); tile.type = 'button'; tile.dataset.square = at; tile.setAttribute('role', 'gridcell'); tile.onclick = function () { choose(at); }; grid.appendChild(tile); squares[at] = tile; }(square)); } }
  makeBoard(); HogDameTransport.onState(update); HogDameTransport.onError(function (data) { if (data && data.message && (!state || state.phase !== 'finished')) { if (window.HogSound) { window.HogSound.play('action-error'); } el('turn').hidden = true; el('hint').hidden = false; el('hint').textContent = data.message; } }); HogResignConfirmation.attach(el('resign'), function () { if (!transitioning && HogDameTransport.resign()) { el('resign').disabled = true; } }); el('replay').onclick = function () { HogDameTransport.replay(); }; window.setInterval(function () { if (state) { updateTimer(state.turnDeadline); } }, 1000); HogDameTransport.connect();
}());
