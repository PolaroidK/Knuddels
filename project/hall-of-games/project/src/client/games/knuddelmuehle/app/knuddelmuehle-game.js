(function () {
  var sounds = window.HogGameSounds && HogGameSounds.create();
  var state = null, previousState = null, selected = null, preview = null, board = document.getElementById('board'), points = [], animationBusy = false, requestPending = false, queue = [];
  function el(id) { return document.getElementById(id); }
  function asset(colour) { var path = '../../assets/figures/full/knuddel-' + colour + '.png'; return window.HogAssetUrl ? HogAssetUrl(path) : path; }
  function mine() { return !animationBusy && !requestPending && state && state.phase === 'active' && state.turn === 'you' && state.legal; }
  function listed(list, point) { return list && list.indexOf(point) !== -1; }
  function targets() { return mine() && state.legal.moves && selected !== null ? state.legal.moves[String(selected)] || [] : []; }
  function legalPoint(point) { var legal = mine() && state.legal; return { source: legal && legal.moves && Object.prototype.hasOwnProperty.call(legal.moves, point), target: listed(targets(), point), free: legal && legal.type === 'place' && listed(legal.points, point), removal: legal && legal.type === 'remove' && listed(legal.points, point) }; }
  function pointClass(point, token, legal) { return 'muehle-point' + (token ? ' occupied' : '') + (legal.source ? ' source' : '') + (legal.target ? ' target' : '') + (legal.removal ? ' removable' : '') + (selected === point ? ' selected' : '') + (state.mills.indexOf(point) !== -1 ? ' mill' : '') + (state.last && (state.last.from === point || state.last.to === point) ? ' last' : '') + (state.last && state.last.removed === point ? ' removed' : '') + (preview === point ? ' preview' : ''); }
  function pointLabel(point, token, legal) { var name = HogMuehlePoints.label(point); if (legal.free) { return name + ': freier Punkt, zum Setzen auswählen'; } if (legal.source) { return name + ': eigener Knuddel, zum Ziehen auswählen'; } if (legal.target) { return name + ': freies Zugziel auswählen'; } if (legal.removal) { return name + ': gegnerischen Knuddel entfernen'; } return name + (token ? ': besetzt' : ': nicht verfügbar'); }
  function updatePoint(point) {
    var button = points[point], token = state.board[point], legal = legalPoint(point), classes = pointClass(point, token, legal), image = button.firstChild, colour, alt;
    if (button.className !== classes) { button.className = classes; }
    button.disabled = !(legal.free || legal.source || legal.target || legal.removal);
    button.setAttribute('aria-label', pointLabel(point, token, legal)); button.setAttribute('aria-pressed', selected === point ? 'true' : 'false');
    if (!token) { if (image) { button.removeChild(image); button.removeAttribute('data-token'); } return; }
    colour = token === state.player.token ? state.player.colour : state.opponent.colour; alt = token === state.player.token ? 'Dein Knuddel' : 'Knuddel von ' + state.opponent.nick;
    if (!image) { image = document.createElement('img'); image.draggable = false; button.appendChild(image); }
    if (button.getAttribute('data-token') !== String(token)) { image.src = asset(colour); button.setAttribute('data-token', token); }
    if (image.alt !== alt) { image.alt = alt; }
  }
  function renderBoard() { var point; for (point = 0; point < 24; point += 1) { updatePoint(point); } }
  function submit(type, first, second) {
    requestPending = true; points.forEach(function (point) { point.disabled = true; }); el('resign').disabled = true;
    if (HogMuehleTransport[type](first, second) === false) { requestPending = false; renderBoard(); el('resign').disabled = false; }
  }
  function choosePoint(point) {
    var legal = legalPoint(point); if (!mine()) { return; }
    if (legal.free) { preview = null; submit('place', point); return; }
    if (legal.removal) { submit('capture', point); return; }
    if (legal.source) { selected = selected === point ? null : point; renderBoard(); el('turn').textContent = phaseHint(); return; }
    if (legal.target) { submit('move', selected, point); selected = null; }
  }
  function createPoint(point) {
    var position = HogMuehlePoints.position(point), button = document.createElement('button'); button.type = 'button'; button.className = 'muehle-point'; button.dataset.point = point; button.style.left = position[0] + '%'; button.style.top = position[1] + '%'; button.setAttribute('aria-label', HogMuehlePoints.label(point));
    button.addEventListener('click', function () { choosePoint(point); });
    button.addEventListener('pointerenter', function (event) { if (event.pointerType !== 'touch' && legalPoint(point).free && preview !== point) { preview = point; renderBoard(); } });
    return button;
  }
  function initializeBoard() { var point; for (point = 0; point < 24; point += 1) { points[point] = createPoint(point); board.appendChild(points[point]); } }
  function phaseHint() {
    if (!state || state.phase === 'finished') { return ''; }
    if (window.HogGameNotice && HogGameNotice.critical(state)) { return HogGameNotice.critical(state); }
    if (!mine()) { return state.opponent.nick + ' ist am Zug'; }
    if (state.legal.type === 'place') { return 'Knuddel setzen'; }
    if (state.legal.type === 'remove') { return 'Gegnerischen Knuddel entfernen'; }
    if (state.legal.type === 'fly') { return selected === null ? 'Knuddel zum Springen wählen' : 'Sprungziel wählen'; }
    return selected === null ? 'Knuddel wählen' : 'Ziel wählen';
  }
  function showResult(next) {
    var title, detail, result = el('board-result');
    if (!animationBusy && sounds) { sounds.update({ id: next.id, active: next.phase === 'active', myTurn: next.turn === 'you', deadline: next.turnDeadline, outcome: next.phase === 'finished' && next.winner === 'you' && !next.abandoned ? 'won' : '', restored: next.restore }); }
    if (next.phase !== 'finished') { result.hidden = true; return; }
    title = next.winner === 'you' ? 'Du hast gewonnen!' : next.winner === 'opponent' ? next.opponent.nick + ' gewinnt.' : 'Unentschieden';
    detail = next.reason || (next.winner === 'draw' ? 'Remis' : 'Die Partie ist entschieden.');
    el('result-title').textContent = title; el('result-detail').textContent = detail;
    result.hidden = animationBusy;
    if (!animationBusy && window.HogDefeat) { HogDefeat.forWinner(next); }
  }
  function time() { var seconds; el('timer').hidden = !state || !state.turnDeadline || state.phase !== 'active'; if (el('timer').hidden) { return; } seconds = Math.max(0, Math.ceil((state.turnDeadline - Date.now()) / 1000)); el('timer').textContent = seconds + ' s'; }
  function render(next) {
    var animationDelay = 0, placed = previousState && previousState.id === next.id && next.board.some(function (token, point) { return token && !previousState.board[point]; }); state = next; preview = null;
    if (!state.legal || state.legal.type !== 'move' && state.legal.type !== 'fly') { selected = null; }
    renderBoard(); if (window.HogMuehleMotion) { animationDelay = HogMuehleMotion.play(board, previousState, state) || 0; }
    previousState = state; el('game').hidden = false; el('status').textContent = '';
    el('you-name').textContent = state.player.nick; el('opponent-name').textContent = state.opponent.nick;
    el('you-place').textContent = state.player.toPlace; el('you-board').textContent = state.player.onBoard; el('opponent-place').textContent = state.opponent.toPlace; el('opponent-board').textContent = state.opponent.onBoard;
    el('you-token').src = asset(state.player.colour); el('opponent-token').src = asset(state.opponent.colour);
    el('you-token').alt = 'Dein Knuddel'; el('opponent-token').alt = state.opponent.nick + 's Knuddel';
    el('turn').hidden = state.phase === 'finished'; el('turn').textContent = phaseHint(); el('hint').textContent = ''; el('hint').hidden = true; el('resign').hidden = state.phase !== 'active'; el('replay').hidden = state.phase !== 'finished';
    time(); return Math.max(animationDelay, placed ? 300 : 0);
  }
  function present(next) {
    var duration;
    if (animationBusy) { queue.push(next); return; }
    requestPending = false;
    if (sounds) { sounds.pause(); }
    duration = render(next); animationBusy = duration > 0;
    if (animationBusy) { points.forEach(function (point) { point.disabled = true; }); }
    el('resign').disabled = animationBusy; el('replay').disabled = animationBusy; showResult(next);
    if (animationBusy) { window.setTimeout(function () {
      animationBusy = false; renderBoard(); el('resign').disabled = false; el('replay').disabled = false; showResult(state);
      if (queue.length) { present(queue.shift()); }
    }, duration); }
  }
  initializeBoard(); HogResignConfirmation.attach(el('resign'), function () { HogMuehleTransport.resign(); });
  el('replay').addEventListener('click', function () { HogMuehleTransport.replay(); }); HogMuehleTransport.onState(present);
  HogMuehleTransport.onError(function (error) { if (sounds && state && state.phase === 'active') { sounds.error(); } requestPending = false; renderBoard(); el('resign').disabled = animationBusy; el('turn').textContent = error.message || 'Das war gerade nicht möglich.'; });
  el('version').textContent = window.Client && Client.pageData ? 'v' + Client.pageData.version : '';
  setInterval(time, 1000); setInterval(function () { HogMuehleTransport.ping(); }, 10000); HogMuehleTransport.connect();
}());
