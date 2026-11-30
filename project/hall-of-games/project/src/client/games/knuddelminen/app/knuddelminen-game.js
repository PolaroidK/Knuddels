// Rendert Knuddelminen und hält Interaktion und Darstellung getrennt vom Transport.
(function () {
  var sounds = window.HogGameSounds && HogGameSounds.create();
  var state = null, previous = null, board = document.getElementById('board'), tiles = [], timer, flagMode = false;
  function el(id) { return document.getElementById(id); }
  function labelFor(cell, row, column) { if (cell.revealed) { return 'Reihe ' + (row + 1) + ', Spalte ' + (column + 1) + (cell.mine ? ': Mine' : cell.adjacent ? ': ' + cell.adjacent + ' Minen in der Nähe' : ': frei'); } return 'Reihe ' + (row + 1) + ', Spalte ' + (column + 1) + (cell.flagged ? ': als Mine markiert' : ': verdecktes Feld'); }
  function fieldSize(next) { return next.difficulty.width * next.difficulty.height; }
  function boardChanged(next) { return !state || !tiles.length || tiles.length !== fieldSize(next) || next.difficulty.width !== state.difficulty.width; }
  function createBoard(next) {
    var fragment = document.createDocumentFragment(), index, tile;
    tiles = []; board.textContent = ''; board.style.gridTemplateColumns = 'repeat(' + next.difficulty.width + ', 1fr)'; board.style.gridTemplateRows = 'repeat(' + next.difficulty.height + ', 1fr)';
    for (index = 0; index < fieldSize(next); index += 1) { tile = document.createElement('button'); tile.type = 'button'; tile.className = 'mine-tile'; tile.dataset.index = index; tile.setAttribute('role', 'gridcell'); tiles.push(tile); fragment.appendChild(tile); }
    board.appendChild(fragment);
  }
  function mine() { var node = document.createElement('i'); node.className = 'mine-core'; node.setAttribute('aria-hidden', 'true'); return node; }
  function updateTile(tile, cell, before, row, column, playable) {
    var revealed = !!cell.revealed, className = 'mine-tile' + (revealed ? ' is-revealed' : ' is-covered') + (cell.flagged ? ' is-flagged' : '') + (cell.mine ? ' is-mine' : '');
    if (revealed && (!before || !before.revealed)) { className += ' tile-reveal'; }
    tile.className = className; tile.disabled = !playable || revealed; tile.setAttribute('aria-label', labelFor(cell, row, column)); tile.textContent = '';
    if (cell.mine) { tile.appendChild(mine()); } else if (revealed && cell.adjacent) { tile.textContent = cell.adjacent; tile.dataset.adjacent = cell.adjacent; } else { delete tile.dataset.adjacent; }
  }
  function renderBoard(next) {
    var width = next.difficulty.width, playable = next.phase === 'active' && !next.me.complete, cells = next.me.board;
    if (boardChanged(next)) { createBoard(next); }
    for (var index = 0; index < fieldSize(next); index += 1) {
      updateTile(tiles[index], cells ? cells[index] : { revealed: false, flagged: false, mine: false, adjacent: null }, previous && previous.me.board && previous.me.board[index], Math.floor(index / width), index % width, playable);
    }
  }
  function minutes(value) { return String(Math.floor(value / 60)).padStart(2, '0') + ':' + String(value % 60).padStart(2, '0'); }
  function renderInputMode() {
    var ended = !state || state.phase !== 'active' || !!state.me.complete;
    el('reveal-mode').disabled = ended;
    el('flag-mode').disabled = ended || !state.me.board;
    el('reveal-mode').setAttribute('aria-pressed', String(!flagMode));
    el('flag-mode').setAttribute('aria-pressed', String(flagMode));
    board.setAttribute('aria-label', 'Dein Minenfeld – ' + (flagMode ? 'Markieren' : 'Aufdecken'));
    board.dataset.inputMode = flagMode ? 'flag' : 'reveal';
    el('input-mode').hidden = ended;
  }
  function updateClock() { if (!state || state.phase !== 'active') { return; } el('clock').textContent = minutes(Math.max(0, Math.floor((Date.now() - state.startedAt) / 1000))); }
  function render(next) {
    var flags, remaining, done = next.phase === 'finished';
    if (!state || state.id !== next.id) { flagMode = false; }
    previous = state; state = next; el('game').hidden = false; renderBoard(next); renderInputMode();
    el('game').classList.toggle('is-solo', !!next.solo);
    el('opponent-card').hidden = !!next.solo;
    el('you-name').textContent = next.me.nick; el('you-score').textContent = next.me.safeRevealed; el('game-mode').textContent = next.solo ? 'Hall of Games · Allein gegen die Uhr' : 'Hall of Games · Minenräumer-Duell';
    if (next.solo) { el('opponent-caption').textContent = 'Modus'; el('opponent-name').textContent = 'Allein'; el('opponent-score').textContent = '⏱'; } else { el('opponent-caption').textContent = 'Gegner'; el('opponent-name').textContent = next.opponent.nick; el('opponent-score').textContent = next.opponent.safeRevealed; }
    el('difficulty').textContent = next.difficulty.label + ' · ' + next.difficulty.width + ' × ' + next.difficulty.height; el('status').textContent = done ? '' : (window.HogGameNotice && HogGameNotice.critical(next)) || (next.me.complete ? (next.me.outcome === 'mine' ? 'Mine erwischt' : 'Feld geräumt') + ' · Gegner räumt weiter' : '');
    el('status').hidden = done || !next.me.complete && !(window.HogGameNotice && HogGameNotice.critical(next)); el('opponent-state').textContent = next.solo ? '' : next.opponent.complete ? (next.opponent.outcome === 'cleared' ? 'Feld geräumt' : next.opponent.outcome === 'mine' ? 'Mine erwischt' : 'aufgegeben') : 'räumt noch';
    flags = next.me.board ? next.me.board.filter(function (cell) { return cell.flagged; }).length : 0; remaining = next.difficulty.mines - flags; el('remaining').hidden = done || !!next.me.complete; el('remaining').textContent = Math.max(0, remaining) + (remaining === 1 ? ' Mine zu markieren' : ' Minen zu markieren');
    if (sounds) { sounds.update({id:next.id,active:!done && !next.me.complete,myTurn:false,restored:next.restore}); }
    if (previous && previous.id === next.id && !next.restore && !done && next.me.board && window.HogSound && next.me.board.some(function (cell, index) { var before = previous.me.board && previous.me.board[index]; return !cell.mine && (cell.revealed && !(before && before.revealed) || !!cell.flagged !== !!(before && before.flagged)); })) { var landed = HogSound.cue('piece-place'); setTimeout(landed, 260); }
    HogMinesResult.render(next); el('resign').hidden = done || !!next.me.complete; el('resign').disabled = false; el('replay').hidden = !done; updateClock();
  }
  board.addEventListener('click', function (event) { var tile = event.target.closest('.mine-tile'), index; if (!tile || !state || state.phase !== 'active' || state.me.complete || tile.classList.contains('is-revealed') || (!flagMode && tile.classList.contains('is-flagged'))) { return; } index = Number(tile.dataset.index); if (flagMode) { HogKnuddelminenTransport.flag(Math.floor(index / state.difficulty.width), index % state.difficulty.width); } else { HogKnuddelminenTransport.reveal(Math.floor(index / state.difficulty.width), index % state.difficulty.width); } });
  board.addEventListener('contextmenu', function (event) { var tile = event.target.closest('.mine-tile'), index; if (!tile || !state || state.phase !== 'active' || state.me.complete || tile.classList.contains('is-revealed')) { return; } event.preventDefault(); index = Number(tile.dataset.index); HogKnuddelminenTransport.flag(Math.floor(index / state.difficulty.width), index % state.difficulty.width); });
  el('flag-mode').addEventListener('click', function () { if (!state || state.phase !== 'active' || state.me.complete || !state.me.board) { return; } flagMode = true; renderInputMode(); });
  el('reveal-mode').addEventListener('click', function () { if (!state || state.phase !== 'active' || state.me.complete) { return; } flagMode = false; renderInputMode(); });
  HogResignConfirmation.attach(el('resign'), function () { if (HogKnuddelminenTransport.resign()) { el('resign').disabled = true; el('status').textContent = 'Partie wird aufgegeben …'; } });
  el('replay').addEventListener('click', function () { HogKnuddelminenTransport.replay(); });
  el('close').addEventListener('click', function () { HogKnuddelminenTransport.close(); });
  HogKnuddelminenTransport.onState(render); HogKnuddelminenTransport.onError(function (error) { if (sounds && state && state.phase === 'active' && !state.me.complete) { sounds.error(); } el('status').hidden = false; el('status').textContent = error.message || 'Das war gerade nicht möglich.'; el('resign').disabled = false; });
  el('version').textContent = window.Client && Client.pageData ? 'v' + Client.pageData.version : ''; timer = setInterval(updateClock, 500); if (timer.unref) { timer.unref(); } HogKnuddelminenTransport.connect();
}());
