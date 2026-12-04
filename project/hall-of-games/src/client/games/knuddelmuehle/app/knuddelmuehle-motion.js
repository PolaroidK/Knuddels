// Spielt die Zustandsdifferenz einer Mühle-Aktion direkt auf dem bestehenden Brett ab.
(function () {
  function point(board, index) { return board.querySelector('[data-point="' + index + '"]'); }
  function position(item) { return { left: item.style.left, top: item.style.top }; }
  function tokenColour(state, token) { return token === state.player.token ? state.player.colour : state.opponent.colour; }
  function image(state, token) { var piece = document.createElement('img'), path = '../../assets/figures/full/knuddel-' + tokenColour(state, token) + '.png'; piece.className = 'muehle-moving-token'; piece.src = window.HogAssetUrl ? HogAssetUrl(path) : path; piece.alt = ''; return piece; }
  function animateMove(board, from, to, state) {
    var source = point(board, from), target = point(board, to), piece, mover, start, end, landed = window.HogSound ? HogSound.cue('piece-place') : null;
    if (!source || !target || !target.firstChild) { return; }
    piece = state.board[to]; if (!piece) { return; }
    start = position(source); end = position(target); mover = image(state, piece); mover.style.left = start.left; mover.style.top = start.top; target.firstChild.classList.add('animation-target'); board.appendChild(mover);
    requestAnimationFrame(function () { mover.classList.add('moving'); mover.style.left = end.left; mover.style.top = end.top; });
    window.setTimeout(function () { mover.remove(); if (target.firstChild) { target.firstChild.classList.remove('animation-target'); } if (landed) { landed(); } }, 470);
  }
  function animateCapture(board, index, previous, state) {
    var target = point(board, index), piece, mover, at, removed = window.HogSound ? HogSound.cue('piece-capture') : null;
    if (!target || !previous.board[index]) { return; }
    piece = previous.board[index]; at = position(target); mover = image(state, piece); mover.style.left = at.left; mover.style.top = at.top; board.appendChild(mover);
    requestAnimationFrame(function () { mover.classList.add('captured'); }); window.setTimeout(function () { mover.remove(); if (removed) { removed(); } }, 430);
  }
  function sameAction(previous, next) {
    var left = previous.last || {}, right = next.last || {};
    return previous.moves === next.moves && left.from === right.from && left.to === right.to && left.removed === right.removed;
  }
  function play(board, previous, next) {
    var last, duration = 0;
    if (!previous || previous.id !== next.id || sameAction(previous, next)) { return duration; }
    last = next.last || {};
    if (last.from == null && last.to !== undefined && next.board[last.to] && !previous.board[last.to] && !next.restore && window.HogSound) { window.setTimeout(HogSound.cue('piece-place'), 300); }
    if (last.from !== null && last.from !== undefined && last.to !== undefined && previous.board[last.from] && next.board[last.to]) { animateMove(board, last.from, last.to, next); duration = 470; }
    if (last.removed !== null && last.removed !== undefined && previous.board[last.removed] && !next.board[last.removed]) { animateCapture(board, last.removed, previous, next); duration = Math.max(duration, 450); }
    return duration;
  }
  window.HogMuehleMotion = { play: play };
}());
