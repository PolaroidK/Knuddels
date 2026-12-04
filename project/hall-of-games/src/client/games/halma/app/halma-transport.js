// Beschreibt ausschließlich die fachlichen Halma-Ereignisse.
(function () {
  var wire = window.HogClientTransport.scope('hog:halma');
  window.HogHalmaTransport = { connect: function () { return wire.send('connect'); }, move: function (token, to) { return wire.send('move', { token: token, to: to }); }, resign: function () { return wire.send('resign'); }, replay: function () { return wire.send('replay'); }, onState: function (handler) { return wire.listen('state', handler); }, onError: function (handler) { return wire.listen('error', handler); } };
}());
