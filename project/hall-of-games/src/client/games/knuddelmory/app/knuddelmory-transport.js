(function () {
  var wire = window.HogClientTransport.scope('hog:memory');
  window.HogMemoryTransport = { available: wire.available, connect: function () { return wire.send('connect'); }, flip: function (index) { return wire.send('flip', { index: index }); }, resign: function () { return wire.send('resign'); }, replay: function () { return wire.send('replay'); }, ping: function () { return wire.send('ping'); }, onState: function (callback) { return wire.listen('state', callback); }, onError: function (callback) { return wire.listen('error', callback); } };
}());
