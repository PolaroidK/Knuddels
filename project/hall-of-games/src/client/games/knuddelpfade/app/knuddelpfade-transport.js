(function () {
  var wire = window.HogClientTransport.scope('hog:paths');
  window.HogPathsTransport = { connect: function () { return wire.send('connect'); }, place: function (index, rotation) { return wire.send('place', { index: index, rotation: rotation }); }, resign: function () { return wire.send('resign'); }, replay: function () { return wire.send('replay'); }, onState: function (callback) { return wire.listen('state', callback); }, onError: function (callback) { return wire.listen('error', callback); } };
}());
