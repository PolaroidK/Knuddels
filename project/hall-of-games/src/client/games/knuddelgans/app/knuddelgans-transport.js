// Beschreibt ausschließlich den fachlichen Ereignisvertrag der Knuddelgans.
(function () {
  var wire = window.HogClientTransport.scope('hog:gans');
  window.HogGansTransport = { connect: function () { return wire.send('connect'); }, roll: function () { return wire.send('roll'); }, resign: function () { return wire.send('resign'); }, replay: function () { return wire.send('replay'); }, onState: function (callback) { return wire.listen('state', callback); }, onError: function (callback) { return wire.listen('error', callback); } };
}());
