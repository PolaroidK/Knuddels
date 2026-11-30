(function () {
  var wire = window.HogClientTransport.scope('hog:boxes');
  window.HogBoxesTransport = { connect: function () { return wire.send('connect'); }, move: function (edge) { return wire.send('move', { edge: edge }); }, resign: function () { return wire.send('resign'); }, replay: function () { return wire.send('replay'); }, onState: function (callback) { return wire.listen('state', callback); }, onError: function (callback) { return wire.listen('error', callback); } };
}());
