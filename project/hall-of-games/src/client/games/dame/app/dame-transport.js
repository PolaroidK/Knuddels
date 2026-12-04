// Beschreibt ausschließlich die fachlichen Ereignisse von Knuddel-Dame.
(function () {
  var wire = window.HogClientTransport.scope('hog:dame');
  window.HogDameTransport = { connect: function () { return wire.send('connect'); }, move: function (from, to) { return wire.send('move', { from: from, to: to }); }, resign: function () { return wire.send('resign'); }, replay: function () { return wire.send('replay'); }, onState: function (callback) { return wire.listen('state', callback); }, onError: function (callback) { return wire.listen('error', callback); } };
}());
