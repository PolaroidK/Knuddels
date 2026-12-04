// Beschreibt ausschließlich den Ereignisvertrag des Knuddelrennen-Pakets.
(function () {
  var wire = window.HogClientTransport.scope('hog:rennen');
  window.HogRennenTransport = { connect: function () { return wire.send('connect'); }, lane: function (lane) { return wire.send('lane', { lane: lane }); }, roll: function () { return wire.send('roll'); }, resign: function () { return wire.send('resign'); }, replay: function () { return wire.send('replay'); }, onState: function (callback) { return wire.listen('state', callback); }, onError: function (callback) { return wire.listen('error', callback); } };
}());
