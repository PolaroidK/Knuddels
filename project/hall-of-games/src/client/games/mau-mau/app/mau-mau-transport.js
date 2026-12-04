// Beschreibt ausschließlich die fachlichen Mau-Mau-Ereignisse.
(function () {
  var wire = window.HogClientTransport.scope('hog:mau-mau');
  window.HogMauMauTransport = { connect: function () { return wire.send('connect'); }, play: function (cardId, suit) { return wire.send('play', { cardId: cardId, suit: suit }); }, draw: function () { return wire.send('draw'); }, mau: function () { return wire.send('mau'); }, catchMau: function () { return wire.send('catch'); }, resign: function () { return wire.send('resign'); }, replay: function () { return wire.send('replay'); }, onState: function (callback) { return wire.listen('state', callback); }, onError: function (callback) { return wire.listen('error', callback); } };
}());
