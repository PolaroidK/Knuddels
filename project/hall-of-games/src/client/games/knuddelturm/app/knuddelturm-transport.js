// Beschreibt ausschließlich die fachlichen Turmzüge.
(function () {
  var wire = window.HogClientTransport.scope('hog:tower');
  window.HogTowerTransport = { connect: function () { return wire.send('connect'); }, select: function (blockId) { return wire.send('select', { blockId:blockId }); }, pull: function (direction, force) { return wire.send('pull', { direction:direction, force:force }); }, place: function (layer, slot) { return wire.send('place', { layer:layer, slot:slot }); }, resign: function () { return wire.send('resign'); }, replay: function () { return wire.send('replay'); }, onState: function (callback) { return wire.listen('state', callback); }, onError: function (callback) { return wire.listen('error', callback); } };
}());
