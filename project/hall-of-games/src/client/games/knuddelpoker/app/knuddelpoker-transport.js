// Beschreibt ausschließlich den fachlichen Knuddelpoker-Eventvertrag.
(function () {
  var wire = window.HogClientTransport.scope('hog:knuddelpoker');
  window.HogKnuddelpokerTransport = { connect: function () { return wire.send('connect'); }, roll: function (held) { return wire.send('roll', { held: held }); }, bank: function () { return wire.send('bank'); }, nextRound: function () { return wire.send('next-round'); }, resign: function () { return wire.send('resign'); }, replay: function () { return wire.send('replay'); }, onState: function (callback) { return wire.listen('state', callback); }, onError: function (callback) { return wire.listen('error', callback); } };
}());
