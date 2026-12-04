(function () {
  var wire = window.HogClientTransport.scope('hog:cross');
  window.HogCrossTransport = { connect: function () { return wire.send('connect'); }, roll: function () { return wire.send('roll'); }, white: function (rowId) { return wire.send('white', { rowId: rowId }); }, passWhite: function () { return wire.send('pass-white'); }, colour: function (rowId, whiteIndex) { return wire.send('colour', { rowId: rowId, whiteIndex: whiteIndex }); }, passColour: function () { return wire.send('pass-colour'); }, resign: function () { return wire.send('resign'); }, replay: function () { return wire.send('replay'); }, onState: function (callback) { return wire.listen('state', callback); }, onError: function (callback) { return wire.listen('error', callback); } };
}());
