// Der gemeinsame HOG-Vertrag übernimmt Versandgrenzen und Wiederaufnahme ohne Zugwiederholung.
(function () {
  var wire=HogClientTransport.scope('hog:meister');
  window.HogMeisterTransport={connect:function () { return wire.send('connect'); },move:function (action) { return wire.send('move',action); },
    resign:function () { return wire.send('resign'); },replay:function () { return wire.send('replay'); },
    onState:function (work) { return wire.listen('state',work); },onError:function (work) { return wire.listen('error',work); }};
}());
