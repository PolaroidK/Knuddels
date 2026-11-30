// Entfaltet die gemeinsame Feld-/Figurenreferenz der Halma-Nachricht für die Ansicht.
(function () {
  function expand(packet) {
    var cells = Object.keys(window.HogHalmaWells).sort(), state = {}, key;
    function cell(index) { if (typeof index !== 'number' || !cells[index]) { throw new Error('Ungültiges Halma-Feld.'); } return cells[index]; }
    if (!packet || packet.format !== 'halma-positions-v1' || packet.positions.length !== packet.players.length * 10) { throw new Error('Ungültiger Halma-Spielstand.'); }
    for (key in packet) { if (Object.prototype.hasOwnProperty.call(packet, key) && key !== 'positions' && key !== 'moves') { state[key] = packet[key]; } }
    state.pieces = packet.positions.map(function (position, index) {
      var player = packet.players[Math.floor(index / 10)];
      return { id: player.id + '-halma-' + (index % 10), owner: player.id, colour: player.colour, seat: player.seat, position: cell(position) };
    });
    state.legal = packet.moves.map(function (move) {
      var piece = state.pieces[move.piece];
      return { token: piece.id, from: piece.position, routes: move.targets.map(function (target) { return { to: cell(target) }; }) };
    });
    state.events = packet.events.map(function (event) {
      var route;
      if (event.type !== 'move') { return { seq: event.seq, type: event.type }; }
      route = event.path.map(cell);
      return { seq: event.seq, type: 'move', token: state.pieces[event.piece].id, from: cell(event.from), path: route, to: route[route.length - 1] };
    });
    return state;
  }
  window.HogHalmaState = { expand: expand };
}());
