// Beschreibt ausschließlich die fachlichen Knuddelminen-Ereignisse.
(function () {
  var wire = window.HogClientTransport.scope('hog:knuddelminen');
  window.HogKnuddelminenTransport = { connect: function () { return wire.send('connect'); }, reveal: function (row, column) { return wire.send('reveal', { row: row, column: column }); }, flag: function (row, column) { return wire.send('flag', { row: row, column: column }); }, resign: function () { return wire.send('resign'); }, replay: function () { return wire.send('replay'); }, close: function () { return window.HogClientTransport.send('hog:close-knuddelminen'); }, onState: function (callback) { return wire.listen('state', callback); }, onError: function (callback) { return wire.listen('error', callback); } };
}());
