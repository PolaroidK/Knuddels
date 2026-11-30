// Beschreibt ausschließlich den fachlichen Ereignisvertrag der Knuddelleiter.
(function () {
  var wire = window.HogClientTransport.scope('hog:leiter');
  window.HogLeiterTransport = { connect: function () { return wire.send('connect'); }, roll: function () { return wire.send('roll'); }, resign: function () { return wire.send('resign'); }, replay: function () { return wire.send('replay'); }, onState: function (callback) { return wire.listen('state', callback); }, onError: function (callback) { return wire.listen('error', callback); } };
}());
