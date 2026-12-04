(function () {
  var wire = window.HogClientTransport.scope('hog:four');
  window.HogFourTransport = { available: wire.available, connect: function () { return wire.send('connect'); }, drop: function (column) { return wire.send('drop', { column: column }); }, resign: function () { return wire.send('resign'); }, replay: function () { return wire.send('replay'); }, ping: function () { return wire.send('ping'); }, onState: function (callback) { return wire.listen('state', callback); }, onError: function (callback) { return wire.listen('error', callback); } };
}());
