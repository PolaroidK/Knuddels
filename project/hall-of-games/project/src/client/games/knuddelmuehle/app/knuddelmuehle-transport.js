(function () {
  var wire = window.HogClientTransport.scope('hog:muehle');
  window.HogMuehleTransport = { connect: function () { return wire.send('connect'); }, place: function (point) { return wire.send('place', { point: point }); }, move: function (from, to) { return wire.send('move', { from: from, to: to }); }, capture: function (point) { return wire.send('capture', { point: point }); }, resign: function () { return wire.send('resign'); }, replay: function () { return wire.send('replay'); }, ping: function () { return wire.send('ping'); }, onState: function (callback) { return wire.listen('state', callback); }, onError: function (callback) { return wire.listen('error', callback); } };
}());
