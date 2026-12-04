// Beschreibt ausschließlich die fachlichen Knack-Ereignisse.
(function () {
  var wire = window.HogClientTransport.scope('hog:knack');
  window.HogKnackTransport = { connect: function () { return wire.send('connect'); }, swap: function (handId, tableId) { return wire.send('swap', { handId: handId, tableId: tableId }); }, swapAll: function () { return wire.send('all'); }, push: function () { return wire.send('push'); }, knock: function () { return wire.send('knock'); }, resign: function () { return wire.send('resign'); }, replay: function () { return wire.send('replay'); }, onState: function (callback) { return wire.listen('state', callback); }, onError: function (callback) { return wire.listen('error', callback); } };
}());
