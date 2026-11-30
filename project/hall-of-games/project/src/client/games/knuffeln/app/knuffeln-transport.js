(function () {
  var wire = window.HogClientTransport.scope('hog:knuffeln');
  window.HogKnuffelnTransport = { connect: function () { return wire.send('connect'); }, roll: function (held) { return wire.send('roll', { held: held }); }, score: function (categoryId) { return wire.send('score', { categoryId: categoryId }); }, resign: function () { return wire.send('resign'); }, replay: function () { return wire.send('replay'); }, onState: function (callback) { return wire.listen('state', callback); }, onError: function (callback) { return wire.listen('error', callback); } };
}());
