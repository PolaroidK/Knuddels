// Bindet sichtbare Auswahl, Zugkraft und freie Ablageposition an den serverautoritativen Zug.
(function () {
  var clock;
  function el(id) { return document.getElementById(id); }
  function updateClock() { var state = HogTowerView.state(), seconds; if (!state || state.phase === 'finished' || !state.turnDeadline) { return; } seconds = Math.max(0, Math.ceil((state.turnDeadline - Date.now()) / 1000)); el('clock').textContent = seconds + ' s'; }
  function pick(blockId) { return HogTowerView.request(function () { return HogTowerTransport.select(blockId); }, function (state) { return (state.legalBlockIds || []).indexOf(blockId) >= 0; }); }
  HogResignConfirmation.attach(el('resign'), function () { return HogTowerView.request(function () { return HogTowerTransport.resign(); }); }); el('replay').addEventListener('click', function () { HogTowerTransport.replay(); }); el('close').addEventListener('click', function () { if (window.HogClientTransport) { HogClientTransport.send('hog:close-knuddelturm'); } });
  HogTowerTransport.onState(function (state) { HogTowerView.render(state); updateClock(); }); HogTowerTransport.onError(function (error) { HogTowerView.showError(error.message || 'Dieser Zug ist gerade nicht möglich.'); });
  clock = setInterval(updateClock, 500); if (clock.unref) { clock.unref(); } window.HogTowerInteractions = { pick:pick, pull:function (direction, force) { return HogTowerView.request(function () { return HogTowerTransport.pull(direction, force); }, function (state) { return state.canPull; }); }, place:function (layer, slot) { return HogTowerView.request(function () { return HogTowerTransport.place(layer, slot); }, function (state) { return state.canPlace; }); } }; HogTowerTransport.connect();
}());
