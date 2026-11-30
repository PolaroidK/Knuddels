// Rendert die SAN-Zugliste und erzeugt einen kompakten PGN-Text.
(function () {
  function render(state) { var list = document.getElementById('move-list'), moves = state.moves || [], index; list.textContent = ''; for (index = 0; index < moves.length; index += 2) { var item = document.createElement('li'); item.innerHTML = '<b>' + (index / 2 + 1) + '.</b> <span>' + moves[index].san + '</span>' + (moves[index + 1] ? '<span>' + moves[index + 1].san + '</span>' : ''); list.appendChild(item); } }
  function pgn(state) { return (state.moves || []).map(function (entry, index) { return (index % 2 === 0 ? Math.floor(index / 2 + 1) + '. ' : '') + entry.san; }).join(' '); }
  window.HogChessMoves = { render: render, pgn: pgn };
}());
