// Die eigentliche Orbit-Steuerung lebt gekapselt im WebGL-Bundle; dieses Modul erhält die öffentliche Aktion.
(function () {
  window.HogTowerCamera = { reset:function () { if (window.HogTowerView) { HogTowerView.resetCamera(); } } };
}());
