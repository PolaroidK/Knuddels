// Rendert Knuddelversi-Zuege in einer nicht unterbrechbaren Brettsequenz.
(function () {
  var sounds = window.HogGameSounds && HogGameSounds.create();
  var state = null, board = document.getElementById('board'), table = document.querySelector('.reversi-table'), squares = [], previous = null, queue = [], animationBusy = false;
  function el(id) { return document.getElementById(id); }
  function figureAlt(colour) { return { blue: 'Blauer Knuddel', orange: 'Orangener Knuddel', green: 'Grüner Knuddel', pink: 'Pinker Knuddel', purple: 'Lila Knuddel', red: 'Roter Knuddel', turquoise: 'Türkiser Knuddel', yellow: 'Gelber Knuddel' }[colour] || 'Knuddel'; }
  function figureSource(colour) { var path = '../../assets/figures/full/knuddel-' + colour + '.png'; return window.HogAssetUrl ? HogAssetUrl(path) : path; }
  function figure(colour) { var image = document.createElement('img'); image.src = figureSource(colour); image.alt = figureAlt(colour); return image; }
  function legalMoves(next) { return (next.legalMoves || []).reduce(function (lookup, move) { lookup[move.row + ':' + move.column] = move; return lookup; }, {}); }
  function square(row, column) {
    var tile = document.createElement('button');
    tile.type = 'button'; tile.className = 'reversi-square'; tile.dataset.row = row; tile.dataset.column = column; tile.setAttribute('role', 'gridcell'); return tile;
  }
  function updateFigure(tile, colour, motion, delay) {
    if (!colour) { if (tile.firstChild) { tile.textContent = ''; } delete tile.dataset.colour; return; }
    if (tile.dataset.colour !== colour || !tile.firstChild) { tile.textContent = ''; tile.appendChild(figure(colour)); tile.dataset.colour = colour; }
    if (motion && tile.firstChild) { tile.firstChild.className = motion; tile.firstChild.style.animationDelay = delay || '0ms'; }
  }
  function updateSquare(tile, row, column, moves) {
    var value = state.board[row][column], before = previous && previous.board[row][column], legal = moves[row + ':' + column], occupied = !!value, label = 'Reihe ' + (row + 1) + ', Spalte ' + (column + 1), classes = 'reversi-square' + (occupied ? ' reversi-occupied' : legal ? ' reversi-legal' : ''), enabled = !animationBusy && !occupied && !!legal && state.phase === 'active' && state.turn === 'you', motion = !before && value ? 'reversi-placed' : before && before !== value ? 'reversi-flipped' : '', delay = motion === 'reversi-flipped' ? (380 + Number(tile.dataset.flipOrder || 0) * 55) + 'ms' : '0ms';
    if (legal && !occupied) { label += ': ' + legal.flips + ' Knuddel drehen'; }
    if (tile.className !== classes) { tile.className = classes; }
    if (tile.getAttribute('aria-label') !== label) { tile.setAttribute('aria-label', label); }
    if (tile.disabled !== !enabled) { tile.disabled = !enabled; }
    updateFigure(tile, occupied ? (value === 1 ? state.player.colour : state.opponent.colour) : null, motion, delay);
  }
  function renderBoard(moves) {
    var row, column, fragment, tile, flipOrder = 0;
    if (!squares.length) {
      fragment = document.createDocumentFragment();
      for (row = 0; row < 8; row += 1) { for (column = 0; column < 8; column += 1) { tile = square(row, column); squares.push(tile); fragment.appendChild(tile); } }
      board.appendChild(fragment);
    }
    for (row = 0; row < 8; row += 1) { for (column = 0; column < 8; column += 1) { tile = squares[row * 8 + column]; tile.dataset.flipOrder = flipOrder; if (previous && previous.board[row][column] && previous.board[row][column] !== state.board[row][column]) { flipOrder += 1; } updateSquare(tile, row, column, moves); } }
  }
  function transitionDuration(next) {
    var flips = 0, placed = false, row, column, before, after;
    if (!state) { return 0; }
    for (row = 0; row < 8; row += 1) { for (column = 0; column < 8; column += 1) { before = state.board[row][column]; after = next.board[row][column]; if (before && after && before !== after) { flips += 1; } else if (!before && after) { placed = true; } } }
    return flips ? 380 + flips * 55 + 520 : placed ? 420 : 0;
  }
  function winnerText(next) {
    if (next.endReason === 'resigned') { return 'Aufgegeben – ' + next.opponent.nick + ' gewinnt.'; }
    return next.winner === 'draw' ? 'Unentschieden' : next.winner === 'you' ? 'Du gewinnst!' : next.opponent.nick + ' gewinnt.';
  }
  function updateActions() { var finished = state && state.phase === 'finished'; el('resign').hidden = !!finished; el('resign').disabled = animationBusy || !state || !!finished; el('replay').hidden = !finished; el('lobby').hidden = !finished; el('replay').disabled = animationBusy; el('lobby').disabled = animationBusy; }
  function showResult() {
    var finished = state && state.phase === 'finished' && !animationBusy;
    if (state && !animationBusy && sounds) { sounds.update({ id: state.id, active: state.phase === 'active', myTurn: state.turn === 'you', deadline: state.turnDeadline, restored: state.restore }); }
    el('result').hidden = !finished;
    if (finished && state.endReason !== 'resigned' && window.HogDefeat) { HogDefeat.forWinner(state); }
    if (finished && state.endReason !== 'resigned' && window.HogVictory) { HogVictory.playForWinner(state, { container: el('result'), sound: !!(window.Client && Client.pageData && Client.pageData.sound) }); }
  }
  function showState(next) {
    var finished = next.phase === 'finished', scores = next.player.score + ' : ' + next.opponent.score;
    previous = state; state = next; el('game').hidden = false; renderBoard(legalMoves(next));
    el('you-name').textContent = next.player.nick; el('you-figure').src = figureSource(next.player.colour); el('you-figure').alt = figureAlt(next.player.colour); el('computer-figure').src = figureSource(next.opponent.colour); el('computer-figure').alt = figureAlt(next.opponent.colour); el('computer-name').textContent = next.opponent.nick; el('you-score').textContent = next.player.score; el('computer-score').textContent = next.opponent.score;
    el('status').textContent = ''; el('turn').hidden = finished; el('turn').textContent = (window.HogGameNotice && HogGameNotice.critical(next)) || (finished ? '' : /pass/i.test(next.notice || '') ? next.notice : next.turn === 'you' ? 'Knuddel setzen' : next.opponent.nick + ' ist am Zug');
    el('result').textContent = finished ? winnerText(next) + '  ' + scores : ''; updateActions(); showResult();
  }
  function present(next) {
    var duration, landed;
    if (animationBusy) { queue.push(next); return; }
    if (sounds) { sounds.pause(); }
    duration = transitionDuration(next); landed = duration && !next.restore && window.HogSound ? HogSound.cue('piece-place') : null; animationBusy = duration > 0; showState(next);
    if (animationBusy) { window.setTimeout(function () { animationBusy = false; if (landed) { landed(); } previous = state; renderBoard(legalMoves(state)); updateActions(); showResult(); if (queue.length) { present(queue.shift()); } }, duration); }
    else if (queue.length) { present(queue.shift()); }
  }
  board.addEventListener('click', function (event) { var tile = event.target.closest('.reversi-square'); if (tile && !tile.disabled) { HogReversiTransport.move(Number(tile.dataset.row), Number(tile.dataset.column)); } });
  HogResignConfirmation.attach(el('resign'), function () { if (HogReversiTransport.resign()) { el('resign').disabled = true; el('turn').hidden = true; el('status').textContent = 'Aufgabe wird bestätigt …'; } });
  el('replay').addEventListener('click', function () { HogReversiTransport.replay(); });
  el('lobby').addEventListener('click', function () { HogReversiTransport.lobby(); });
  el('close').addEventListener('click', function () { HogReversiTransport.close(); });
  HogReversiTransport.onState(present); HogReversiTransport.onError(function (error) { if (sounds && state && state.phase === 'active') { sounds.error(); } el('turn').hidden = true; el('status').textContent = error.message || 'Das war gerade nicht möglich.'; if (state && state.phase === 'active' && !animationBusy) { el('resign').disabled = false; } });
  el('version').textContent = window.Client && Client.pageData ? 'v' + Client.pageData.version : ''; HogReversiTransport.connect();
}());
