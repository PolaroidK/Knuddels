(function () {
  var sounds = window.HogGameSounds && HogGameSounds.create();
  var board = document.getElementById('knuddel-board'), guides = document.getElementById('column-guides'), state = null, game = document.getElementById('game-view'), previewColumn = -1, renderedBoard = null, renderedKey = '', boardEnabled = null, renderedBadge = '';
  var animationBusy = false, dropPending = false, queue = [];
  function element(id) { return document.getElementById(id); }
  function send(type, data) { return window.HogFourTransport && HogFourTransport[type](data); }
  function yourTurn() { return state && !animationBusy && !dropPending && state.phase === 'active' && state.turn === 'you' && (!state.turnDeadline || state.turnDeadline > Date.now()); }
  function previewRow(column) { var row; for (row = state.board.length - 1; row >= 0; row -= 1) { if (!state.board[row][column]) { return row; } } return -1; }
  function stateKey(next) { return next.id + '|' + next.board.map(function (line) { return line.join(''); }).join('/'); }
  function tokenSource(token) { var player = state && state.player, opponent = state && state.opponent, colour = player && player.token === token ? player.colour : opponent && opponent.token === token ? opponent.colour : token === 1 ? 'red' : 'yellow', path = '../../assets/figures/full/knuddel-' + colour + '.png'; return window.HogAssetUrl ? HogAssetUrl(path) : path; }
  function addKnuddel(slot, token, fresh, preview) {
    var piece = document.createElement('img');
    piece.className = 'knuddel' + (fresh ? ' placed' : '') + (preview ? ' preview-knuddel' : ''); piece.src = tokenSource(token); piece.alt = ''; piece.draggable = false; slot.appendChild(piece);
  }
  function cell(row, column, token) {
    var slot = document.createElement('button'), winning = state.winning && state.winning.some(function (item) { return item.row === row && item.column === column; });
    var fresh = token && (!renderedBoard || renderedBoard[row][column] !== token);
    slot.type = 'button'; slot.className = 'slot' + (token ? ' occupied token-' + token : '') + (winning ? ' winning' : ''); slot.dataset.column = column; slot.disabled = !yourTurn() || !!state.board[0][column]; slot.setAttribute('aria-label', 'Spalte ' + (column + 1));
    if (token) { addKnuddel(slot, token, fresh, false); }
    return slot;
  }
  function guide(column) {
    var button = document.createElement('button'), piece = document.createElement('img');
    button.type = 'button'; button.className = 'column-guide'; button.dataset.column = column; button.disabled = !yourTurn() || !!state.board[0][column];
    button.setAttribute('aria-label', 'Knuddel in Spalte ' + (column + 1) + ' einwerfen'); button.setAttribute('aria-pressed', previewColumn === column ? 'true' : 'false');
    piece.src = tokenSource(state.player.token); piece.alt = ''; piece.draggable = false; button.appendChild(piece); return button;
  }
  function renderBoard() {
    if (!state || !state.board) { return; }
    board.textContent = ''; guides.textContent = '';
    state.board[0].forEach(function (unused, column) { guides.appendChild(guide(column)); });
    state.board.forEach(function (line, row) { line.forEach(function (token, column) { board.appendChild(cell(row, column, token)); }); });
    renderedBoard = state.board.map(function (line) { return line.slice(); }); boardEnabled = null;
  }
  function clearPreview() {
    var slot = board.querySelector('.slot.preview'), selected = previewColumn;
    if (slot) { slot.classList.remove('preview', 'token-1', 'token-2'); slot.querySelector('.preview-knuddel').remove(); }
    if (selected >= 0 && guides.children[selected]) { guides.children[selected].classList.remove('selected'); guides.children[selected].setAttribute('aria-pressed', 'false'); }
    Array.prototype.forEach.call(board.children, function (item) { if (Number(item.dataset.column) === selected) { item.classList.remove('column-selected'); } }); previewColumn = -1;
  }
  function setPreview(column) {
    var row, slot;
    if (previewColumn === column || !yourTurn()) { return; }
    clearPreview(); row = previewRow(column); previewColumn = column;
    if (row < 0) { return; }
    slot = board.children[row * state.board[0].length + column]; slot.classList.add('preview', 'token-' + state.player.token); addKnuddel(slot, state.player.token, false, true);
    guides.children[column].classList.add('selected'); guides.children[column].setAttribute('aria-pressed', 'true');
    Array.prototype.forEach.call(board.children, function (item) { if (Number(item.dataset.column) === column) { item.classList.add('column-selected'); } });
  }
  function refreshTurn() {
    var enabled = yourTurn(), badge = (window.HogGameNotice && HogGameNotice.critical(state)) || (animationBusy ? 'Knuddel fällt' : dropPending ? 'Einwurf wird bestätigt …' : enabled ? 'Spalte wählen' : state.opponent.nick + ' ist am Zug');
    if (enabled !== boardEnabled) { Array.prototype.forEach.call(board.children, function (slot) { slot.disabled = !enabled || !!state.board[0][Number(slot.dataset.column)]; }); boardEnabled = enabled; }
    Array.prototype.forEach.call(guides.children, function (button) { button.disabled = !enabled || !!state.board[0][Number(button.dataset.column)]; });
    if (!enabled && previewColumn !== -1) { clearPreview(); }
    element('turn-badge').hidden = state.phase === 'finished' || !element('match-status').hidden;
    element('resign').disabled = animationBusy || dropPending;
    element('result-card').hidden = state.phase !== 'finished' || animationBusy;
    if (!animationBusy && sounds) { sounds.update({ id: state.id, active: state.phase === 'active', myTurn: state.turn === 'you', deadline: state.turnDeadline, outcome: state.phase === 'finished' && state.winner === 'you' && !state.abandoned ? 'won' : '', restored: state.restore }); }
    if (state.phase === 'finished' && !animationBusy && window.HogDefeat) { HogDefeat.forWinner(state); }
    if (badge !== renderedBadge) { element('turn-badge').textContent = badge; renderedBadge = badge; }
  }
  function render(next) {
    var changed = renderedKey !== stateKey(next);
    state = next;
    game.hidden = false; game.classList.toggle('is-finished', next.phase === 'finished'); element('you-name').textContent = next.player.nick; element('opponent-name').textContent = next.opponent.nick; element('match-status').textContent = ''; element('match-status').hidden = true;
    element('resign').hidden = next.phase !== 'active'; element('result-message').textContent = next.notice || (next.winner === 'you' ? 'Du hast gewonnen.' : next.winner ? 'Dein Gegner hat gewonnen.' : 'Unentschieden.');
    element('board-help').hidden = true; element('board-help').textContent = '';
    if (changed) { previewColumn = -1; renderBoard(); renderedKey = stateKey(next); }
    refreshTurn();
  }
  function present(next) {
    var changed = renderedKey !== stateKey(next), falling = state && state.id === next.id && changed;
    if (animationBusy) { queue.push(next); return; }
    if (sounds) { sounds.pause(); }
    var landed = falling && !next.restore && window.HogSound ? HogSound.cue('piece-place') : null;
    if (changed || next.phase === 'finished') { dropPending = false; }
    animationBusy = !!falling; render(next);
    if (falling) { window.setTimeout(function () {
      Array.prototype.forEach.call(board.querySelectorAll('.placed'), function (piece) { piece.classList.remove('placed'); });
      animationBusy = false; if (landed) { landed(); } refreshTurn();
      if (queue.length) { present(queue.shift()); }
    }, 340); }
  }
  function pointerPreview(event) { var target = event.target.closest('[data-column]'); if (target && event.pointerType !== 'touch') { setPreview(Number(target.dataset.column)); } }
  function chooseColumn(event) { var target = event.target.closest('[data-column]'), column; if (!target || !yourTurn()) { return; } column = Number(target.dataset.column); if (previewRow(column) < 0) { return; } if (window.matchMedia && window.matchMedia('(pointer:coarse)').matches && previewColumn !== column) { setPreview(column); element('board-help').hidden = false; element('board-help').textContent = 'Erneut antippen zum Einwerfen'; return; } element('board-help').hidden = true; clearPreview(); dropPending = send('drop', column) !== false; refreshTurn(); }
  board.addEventListener('pointermove', pointerPreview); guides.addEventListener('pointermove', pointerPreview); board.addEventListener('click', chooseColumn); guides.addEventListener('click', chooseColumn);
  HogResignConfirmation.attach(element('resign'), function () { send('resign'); });
  element('play-again').addEventListener('click', function () { send('replay'); });
  HogFourTransport.onState(present);
  HogFourTransport.onError(function (error) { if (sounds && state && state.phase === 'active') { sounds.error(); } dropPending = false; refreshTurn(); element('turn-badge').hidden = true; element('match-status').textContent = error.message; element('match-status').hidden = false; });
  element('version').textContent = window.Client && Client.pageData ? 'v' + Client.pageData.version : '';
  HogFourTransport.connect();
  setInterval(function () { if (HogFourTransport.available()) { HogFourTransport.ping(); } }, 10000);
  setInterval(function () { if (state && state.phase === 'active') { refreshTurn(); } }, 1000);
}());
