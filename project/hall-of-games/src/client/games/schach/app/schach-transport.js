// Beschreibt ausschließlich die fachlichen Schach-Ereignisse.
(function () {
  var wire = window.HogClientTransport.scope('hog:chess');
  window.HogSchachTransport = { connect: function () { return wire.send('connect'); }, move: function (from, to, promotion) { return wire.send('move', { from: from, to: to, promotion: promotion || 0 }); }, computerMove: function (move) { return wire.send('computer-move', move); }, draw: function () { return wire.send('draw-offer'); }, decline: function () { return wire.send('draw-decline'); }, resign: function () { return wire.send('resign'); }, replay: function () { return wire.send('replay'); }, onState: function (callback) { return wire.listen('state', callback); }, onError: function (callback) { return wire.listen('error', callback); } };
}());
