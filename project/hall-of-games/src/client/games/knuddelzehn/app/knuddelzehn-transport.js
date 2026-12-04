// Beschreibt ausschließlich den fachlichen Knuddelzehn-Eventvertrag.
(function () {
  var wire = window.HogClientTransport.scope('hog:knuddelzehn');
  window.HogKnuddelzehnTransport = { connect: function () { return wire.send('connect'); }, roll: function () { return wire.send('roll'); }, risk: function (indexes) { return wire.send('risk', { indexes: indexes }); }, bank: function (indexes) { return wire.send('bank', { indexes: indexes }); }, resign: function () { return wire.send('resign'); }, replay: function () { return wire.send('replay'); }, onState: function (callback) { return wire.listen('state', callback); }, onError: function (callback) { return wire.listen('error', callback); } };
}());
