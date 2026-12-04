// Animiert den zuletzt übertragenen Zug als eigenen, kurzen Bewegungsablauf.
(function () {
  function cell(board, square) { return board.querySelector('[data-square="' + square + '"]'); }
  function centre(board, element) { var box = element.getBoundingClientRect(), bounds = board.getBoundingClientRect(); return { left: box.left - bounds.left + box.width / 2, top: box.top - bounds.top + box.height / 2, size: box.width }; }
  function mover(next, piece, point) { var mine = piece * next.player.side > 0, colour = mine ? next.player.colour : next.opponent.colour, king = Math.abs(piece) === 2, path = '../../assets/figures/full/knuddel-' + colour + (king ? '-king' : '') + '.png', item = document.createElement('img'); item.className = 'dame-moving-knuddel'; item.src = window.HogAssetUrl ? HogAssetUrl(path) : path; item.alt = ''; item.style.left = point.left + 'px'; item.style.top = point.top + 'px'; item.style.width = point.size * 0.82 + 'px'; item.style.height = point.size * 0.82 + 'px'; return item; }
  function same(left, right) { return !left || !right || !right.last || left.id !== right.id || left.last && left.last.from === right.last.from && left.last.to === right.last.to && left.last.capture === right.last.capture; }
  function play(board, previous, next, complete) {
    var last, from, to, moving, source, captured, capturedImage, end;
    complete = complete || function () {};
    if (same(previous, next)) { complete(); return; }
    last = next.last; from = cell(board, last.from); to = cell(board, last.to); if (!from || !to) { complete(); return; }
    source = from.querySelector('.dame-knuddel'); moving = mover(next, previous.board[last.from], centre(board, from)); board.appendChild(moving); if (source) { source.classList.add('dame-motion-hidden'); }
    requestAnimationFrame(function () { end = centre(board, to); moving.style.left = end.left + 'px'; moving.style.top = end.top + 'px'; });
    if (last.capture !== null) { captured = cell(board, last.capture); capturedImage = captured && captured.querySelector('.dame-knuddel'); if (capturedImage) { capturedImage.classList.add('dame-capture-fading'); } }
    var placement = last.capture === null && window.HogSound ? window.HogSound.cue('piece-place') : null;
    if (last.capture !== null && window.HogSound) { window.HogSound.play('piece-capture'); }
    window.setTimeout(function () { moving.remove(); if (source) { source.classList.remove('dame-motion-hidden'); } if (capturedImage) { capturedImage.classList.remove('dame-capture-fading'); } if (placement) { placement(); } complete(); }, 480);
  }
  window.HogDameMotion = { play: play };
}());
