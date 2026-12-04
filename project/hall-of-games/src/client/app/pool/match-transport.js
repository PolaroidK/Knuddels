(function () {
  var wire = window.HogClientTransport.scope(window.HogPoolEventPrefix || 'hog:8ball');
  window.HogMatchTransport = {
    available: wire.available,
    connect: function () { return wire.send('connect'); }, startShot: function (shot) { return wire.send('shot-start', shot); }, finishShot: function (shotId, outcome) { return wire.send('shot-end', { shotId: shotId, outcome: outcome }); }, finishComputerShot: function (shotId, outcome) { return wire.send('bot-shot-end', { shotId: shotId, outcome: outcome }); }, aim: function (data) { return wire.send('aim', data); }, breakChoice: function (action) { return wire.send('break-choice', { action: action }); }, resign: function () { return wire.send('resign'); }, replay: function () { return wire.send('replay'); }, ping: function () { return wire.send('ping'); }, onState: function (callback) { return wire.listen('state', callback); }, onShot: function (callback) { return wire.listen('shot', callback); }, onComputerShot: function (callback) { return wire.listen('bot-shot', callback); }, onAim: function (callback) { return wire.listen('aim', callback); }, onError: function (callback) { return wire.listen('error', callback); }
  };
}());
