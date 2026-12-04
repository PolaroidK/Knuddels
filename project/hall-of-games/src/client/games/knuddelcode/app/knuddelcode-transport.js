(function () {
  var wire = window.HogClientTransport.scope('hog:code');
  window.HogKnuddelcodeTransport = { connect: function () { return wire.send('connect'); }, setSecret: function (code) { return wire.send('set-secret', { code: code }); }, guess: function (code) { return wire.send('guess', { code: code }); }, resign: function () { return wire.send('resign'); }, replay: function () { return wire.send('replay'); }, onState: function (callback) { return wire.listen('state', callback); }, onError: function (callback) { return wire.listen('error', callback); } };
}());
