(function () {
  var sounds = window.HogGameSounds && HogGameSounds.create();
  var state = null, previousBoxes = {}, previousEdges = {}, requestPending = false, board = document.getElementById('board');
  function el(id) { return document.getElementById(id); }
  function key(type, row, column) { return type + '-' + row + '-' + column; }
  function owner(box) { return state.boxes[box] || ''; }
  function canMove() { return !requestPending && state && state.phase === 'active' && state.turn === 'you'; }
  function dot(row, column) { var node = document.createElement('i'); node.className = 'dot'; node.style.gridArea = (row * 2 + 1) + ' / ' + (column * 2 + 1); return node; }
  function line(type, row, column) { var value = key(type, row, column), node = document.createElement('button'), claimed = state.edges.indexOf(value) !== -1, fresh = claimed && !previousEdges[value]; node.type = 'button'; node.className = 'line line-' + type + (claimed ? ' claimed' : '') + (fresh ? ' claimed-now' : ''); node.style.gridArea = type === 'h' ? (row * 2 + 1) + ' / ' + (column * 2 + 2) : (row * 2 + 2) + ' / ' + (column * 2 + 1); node.disabled = claimed || !canMove(); node.setAttribute('aria-label', (type === 'h' ? 'Waagerechte' : 'Senkrechte') + ' Linie von Reihe ' + (row + 1) + ', Spalte ' + (column + 1) + ' bis Reihe ' + (row + (type === 'v' ? 2 : 1)) + ', Spalte ' + (column + (type === 'h' ? 2 : 1))); node.addEventListener('click', function () { if (canMove() && HogBoxesTransport.move(value)) { requestPending = true; Array.prototype.forEach.call(board.querySelectorAll('button'), function (button) { button.disabled = true; }); } }); return node; }
  function mascot(colour, role) { var node = document.createElement('img'), path = '../../assets/figures/full/knuddel-' + colour + '.png', details = [path, role === 'player' ? 'Dein Knuddel' : role === 'computer' ? 'Knuddel des Computers' : 'Knuddel des Gegners']; node.className = 'box-mascot'; node.src = window.HogAssetUrl ? HogAssetUrl(details[0]) : details[0]; node.alt = details[1]; return node; }
  function box(row, column) { var node = document.createElement('div'), value = owner('b-' + row + '-' + column), boxKey = 'b-' + row + '-' + column, mine = value === state.player.id, computer = value && state.opponent.computer && !mine, role = mine ? 'player' : computer ? 'computer' : 'opponent', ownerData = mine ? state.player : state.opponent; node.className = 'box-owner' + (value ? ' owned colour-' + ownerData.colour : '') + (mine ? ' player' : computer ? ' computer' : value ? ' opponent' : '') + (value && !previousBoxes[boxKey] ? ' captured' : ''); node.style.gridArea = (row * 2 + 2) + ' / ' + (column * 2 + 2); if (value) { node.appendChild(mascot(ownerData.colour, role)); } return node; }
  function renderBoard() { var row, column; board.textContent = ''; for (row = 0; row < state.size; row += 1) { for (column = 0; column < state.size; column += 1) { board.appendChild(box(row, column)); } } for (row = 0; row <= state.size; row += 1) { for (column = 0; column <= state.size; column += 1) { board.appendChild(dot(row, column)); if (column < state.size) { board.appendChild(line('h', row, column)); } if (row < state.size) { board.appendChild(line('v', row, column)); } } } }
  function finishedText() { return state.winner === 'you' ? 'Du gewinnst die Partie!' : state.winner === 'draw' ? 'Unentschieden!' : 'Gegner gewinnt die Partie.'; }
  function render(next) {
    var sameGame = !!(state && state.id === next.id);
    if (sounds) { sounds.pause(); }
    requestPending = false;
    previousBoxes = state && state.id === next.id && state.boxes ? state.boxes : {};
    previousEdges = state && state.id === next.id && state.edges ? state.edges.reduce(function (lookup, edge) { lookup[edge] = true; return lookup; }, {}) : {};
    state = next;
    var finished = state.phase === 'finished', captured = Object.keys(state.boxes).some(function (boxKey) { return !previousBoxes[boxKey]; });
    el('game').hidden = false;
    el('you-name').textContent = state.player.nick; el('you-score').textContent = state.player.score;
    el('moves').textContent = state.moves; el('opponent-name').textContent = state.opponent.nick; el('opponent-score').textContent = state.opponent.score;
    el('status').hidden = true; el('status').textContent = '';
    el('turn').hidden = finished;
    el('turn').textContent = (window.HogGameNotice && HogGameNotice.critical(state)) || (finished ? '' : canMove() ? captured ? 'Kästchen gewonnen – noch eine Linie wählen' : 'Dein Zug – eine Linie wählen' : state.opponent.nick + (captured ? ' schließt ein Kästchen und bleibt am Zug' : ' ist am Zug'));
    el('result').hidden = !finished; el('result').textContent = finished ? finishedText() : '';
    el('resign').hidden = finished; el('resign').disabled = false; el('play-again').hidden = !finished;
    renderBoard();
    var changed = sameGame && (captured || next.edges.some(function (edge) { return !previousEdges[edge]; }));
    var landed = changed && !next.restore && window.HogSound ? HogSound.cue('piece-place') : null, generation = window.HogSound && HogSound.generation(), audible = window.HogSound && HogSound.enabled();
    function finishSound() {
      if (state !== next) { return; }
      if (landed) { landed(); }
      if (sounds) { sounds.update({ id: next.id, active: !finished, myTurn: next.turn === 'you', deadline: next.turnDeadline, restored: next.restore || !audible || generation !== HogSound.generation() }); }
      if (finished && window.HogDefeat && audible && generation === HogSound.generation()) { HogDefeat.forWinner(next); }
    }
    if ((changed || finished) && (sounds || window.HogSound || window.HogDefeat)) { window.setTimeout(finishSound, captured ? 650 : 420); } else { finishSound(); }
    if (window.HogVictory) { HogVictory.playForWinner(next, { container: el('result'), sound: !!(window.Client && Client.pageData && Client.pageData.sound) }); }
  }
  HogResignConfirmation.attach(el('resign'), function () { if (HogBoxesTransport.resign()) { el('resign').disabled = true; el('status').textContent = 'Partie wird aufgegeben …'; } });
  el('play-again').addEventListener('click', function () { HogBoxesTransport.replay(); });
  HogBoxesTransport.onState(render); HogBoxesTransport.onError(function (error) { if (sounds && state && state.phase === 'active') { sounds.error(); } requestPending = false; if (state) { renderBoard(); } el('status').hidden = false; el('status').textContent = error.message || 'Das war gerade nicht möglich.'; el('resign').disabled = false; }); el('version').textContent = window.Client && Client.pageData ? 'v' + Client.pageData.version : ''; HogBoxesTransport.connect();
}());
