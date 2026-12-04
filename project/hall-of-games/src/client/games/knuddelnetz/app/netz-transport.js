(function () {
  var wire=HogClientTransport.scope('hog:netz');
  window.HogNetzTransport={connect:function () { return wire.send('connect'); },place:function (action) { return wire.send('place',action); },
    ready:function (action) { return wire.send('ready',action); },resign:function () { return wire.send('resign'); },replay:function () { return wire.send('replay'); },
    onState:function (work) { return wire.listen('state',work); },onError:function (work) { return wire.listen('error',work); }};
}());
