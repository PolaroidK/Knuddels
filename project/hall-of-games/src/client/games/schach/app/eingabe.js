// Übersetzt Klick-Klick und Ziehen auf regelkonforme Feldpaare.
(function () {
  function attach(board, getState, choose, options) { var selected = null, dragged = null; options = options || {};
    function square(node) { var piece = node && node.closest ? node.closest('[data-square]') : null; return piece ? Number(piece.dataset.square) : null; }
    function paint() { var state = getState(); if (options.onSelection) { options.onSelection(selected); } else if (window.HogChess3D) { HogChess3D.update(state, selected); } else { HogChessMarkers.render(board, state, selected); } }
    function clear() { selected = null; paint(); }
    function chooseSquare(target) {
      var state = getState(), next = typeof target === 'number' ? target : square(target), legal;
      if (options.canChoose && !options.canChoose()) { return; }
      if (!state || state.phase !== 'active' || state.turn !== 'you' || next === null) { clear(); return; }
      if (selected === null) { if (state.board[next] && (state.board[next] > 0 ? 'w' : 'b') === state.side) { selected = next; paint(); } return; }
      legal = (state.legal || []).filter(function (move) { return move.from === selected && move.to === next; })[0];
      if (legal) { if (choose(legal) !== false) { clear(); } return; }
      selected = state.board[next] && (state.board[next] > 0 ? 'w' : 'b') === state.side ? next : null; paint();
    }
    board.addEventListener('click', function (event) { if (!window.HogChess3D) { chooseSquare(event.target); } });
    board.addEventListener('pointerdown', function (event) { if (window.HogChess3D) { return; } dragged = square(event.target); if (dragged !== null) { board.setPointerCapture && board.setPointerCapture(event.pointerId); } });
    board.addEventListener('pointerup', function (event) { var target, to, state, legal; if (window.HogChess3D) { return; } target = document.elementFromPoint(event.clientX, event.clientY); to = square(target); state = getState(); if (dragged !== null && to !== null && dragged !== to && state && (!options.canChoose || options.canChoose())) { legal = (state.legal || []).filter(function (move) { return move.from === dragged && move.to === to; })[0]; if (legal) { choose(legal); } } dragged = null; });
    return { reset: clear, chooseSquare: chooseSquare, selected: function () { return selected; }, paint: paint };
  }
  window.HogChessInput = { attach: attach };
}());
