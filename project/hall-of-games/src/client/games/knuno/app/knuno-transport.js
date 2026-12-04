(function () {
  var wire = window.HogClientTransport.scope('hog:knuno');
  window.HogKnunoTransport = { connect: function () { return wire.send('connect'); }, play: function (cardId, colour) { return wire.send('play', { cardId: cardId, colour: colour }); }, draw: function () { return wire.send('draw'); }, call: function () { return wire.send('call'); }, catchMiss: function () { return wire.send('catch'); }, resign: function () { return wire.send('resign'); }, replay: function () { return wire.send('replay'); }, ping: function () { return wire.send('ping'); }, onState: function (callback) { return wire.listen('state', callback); }, onError: function (callback) { return wire.listen('error', callback); } };
}());
