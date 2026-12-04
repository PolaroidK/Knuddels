// Beschreibt ausschließlich die fachlichen Ereignisse dieses Spielpakets.
(function () {
  var wire = window.HogClientTransport.scope('hog:aergere');
  window.HogAergereTransport = { connect: function () { return wire.send('connect'); }, roll: function () { return wire.send('roll'); }, move: function (tokenId) { return wire.send('move', { tokenId: tokenId }); }, resign: function () { return wire.send('resign'); }, replay: function () { return wire.send('replay'); }, onState: function (callback) { return wire.listen('state', callback); }, onError: function (callback) { return wire.listen('error', callback); } };
}());
