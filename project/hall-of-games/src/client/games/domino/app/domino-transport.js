(function () {
  var wire=HogClientTransport.scope('hog:domino');
  window.HogDominoTransport={send:function (type,action) { return wire.send(type,action); },
    connect:function () { return wire.send('connect'); },onState:function (work) { return wire.listen('state',work); },onError:function (work) { return wire.listen('error',work); }};
}());
