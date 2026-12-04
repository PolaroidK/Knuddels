// Beschreibt ausschließlich die fachlichen Knuddelversi-Ereignisse.
(function () {
  var wire = window.HogClientTransport.scope('hog:reversi');
  window.HogReversiTransport = { connect: function () { return wire.send('connect'); }, move: function (row, column) { return wire.send('move', { row: row, column: column }); }, resign: function () { return wire.send('resign'); }, replay: function () { return wire.send('replay'); }, lobby: function () { return wire.send('lobby'); }, close: function () { return window.HogClientTransport.send('hog:close-reversi'); }, onState: function (callback) { return wire.listen('state', callback); }, onError: function (callback) { return wire.listen('error', callback); } };
}());
