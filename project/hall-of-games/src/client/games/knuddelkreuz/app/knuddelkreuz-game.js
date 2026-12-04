// Ordnet persönliche Entscheidungen, Würfelabschluss und das einmalige Brett-Ergebnis.
(function () {
  var sounds = window.HogGameSounds && HogGameSounds.create();
  var state = null, busy = false, awaiting = false, queue = [], lastKey = '', errorText = '', resultKey = '';
  function el(id) { return document.getElementById(id); }
  function complete(next) { return next.phase === 'finished' || next.players.some(function (player) { return player.id === next.player.id && player.resigned; }); }
  function locked() { return busy || awaiting || !state || complete(state); }
  function key(next) { var copy = Object.assign({}, next); delete copy.turnDeadline; delete copy.notice; return JSON.stringify(copy) + (window.HogGameNotice && HogGameNotice.critical(next) || ''); }
  function request(action) {
    if (locked()) { return false; } awaiting = true; errorText = ''; present();
    if (action() === false) { awaiting = false; errorText = 'Verbindung unterbrochen. Bitte erneut versuchen.'; present(); return false; } return true;
  }
  function chooseColour(rowId, value, options) {
    if (options.length) { request(function () { return HogCrossTransport.colour(rowId, options[0].whiteIndex); }); }
  }
  function choose(rowId, value) {
    if (locked()) { return; }
    if (state.phase === 'white' && state.canRespondWhite && state.whiteOptions.some(function (option) { return option.rowId === rowId && option.value === value; })) { request(function () { return HogCrossTransport.white(rowId); }); }
    else if (state.phase === 'colour' && state.turn === 'you') { chooseColour(rowId, value, state.colourOptions.filter(function (option) { return option.rowId === rowId && option.value === value; })); }
  }
  function decisionText() {
    if (complete(state)) { return ''; }
    return errorText || window.HogGameNotice && HogGameNotice.critical(state) || (busy ? 'Würfel kommen zur Ruhe …' : awaiting ? 'Entscheidung wird bestätigt …' : state.phase === 'white' ? state.canRespondWhite ? 'Weiße Summe ' + state.whiteSum + ' kreuzen oder auslassen' : 'Warte auf die übrigen weißen Entscheidungen' : state.phase === 'colour' ? state.turn === 'you' ? 'Weiß und Farbe kombinieren oder Fehlwurf nehmen' : 'Gegenüber wählt eine Farbkombination' : state.turn === 'you' ? 'Sechs Würfel werfen' : 'Gegnerwurf abwarten');
  }
  function clock() { var seconds = state && state.turnDeadline ? Math.max(0, Math.ceil((state.turnDeadline - Date.now()) / 1000)) : null; el('clock').hidden = seconds === null || complete(state); el('clock').textContent = seconds === null ? '' : seconds + ' s'; }
  function present() {
    if (!state) { return; } var finished = complete(state), blocked = locked();
    el('game').hidden = false; el('game').classList.toggle('cross-game--finished', finished);
    el('decision').textContent = decisionText(); el('decision').classList.toggle('decision--error', !!errorText && !finished);
    el('turn-name').textContent = state.turnNick; el('turn-name').title = state.turnNick;
    el('white-sum').textContent = state.dice ? 'Weiß: ' + state.whiteSum : ''; el('white-sum').hidden = !state.dice;
    el('roll').hidden = finished || state.phase !== 'roll' || state.turn !== 'you'; el('roll').disabled = blocked;
    el('resign').hidden = finished; el('resign').disabled = blocked;
    el('pass').hidden = finished || !(state.phase === 'white' && state.canRespondWhite || state.phase === 'colour' && state.turn === 'you'); el('pass').disabled = blocked;
    el('pass').textContent = state.phase === 'white' ? 'Weiß auslassen' : 'Fehlwurf nehmen';
    HogCrossSheet.render(state, blocked, choose); clock();
  }
  function finalise() {
    if (sounds) { sounds.update({id:state.id,active:!complete(state),myTurn:state.phase === 'white' ? state.canRespondWhite : state.turn === 'you',deadline:state.turnDeadline,restored:state.restore}); }
    if (!complete(state) || resultKey === state.id) { return; } resultKey = state.id;
    el('finish').hidden = false; HogCrossResults.render(state);
    if (state.phase === 'finished') {
      var victory = Object.assign({}, state, { ranking:(state.ranking || []).map(function (entry) { return Object.assign({}, entry, { total:entry.score }); }) });
      if (window.HogDefeat) { HogDefeat.forLeader(victory); }
      if (window.HogVictory) { HogVictory.playForLeader(victory, { container:el('finish').closest('.hog-board-result'), sound:!!(window.Client && Client.pageData && Client.pageData.sound) }); }
    }
    if (el('finish').scrollIntoView) { el('finish').scrollIntoView({ block:'center', behavior:'smooth' }); }
  }
  function drain() {
    if (busy || !queue.length) { return; }
    state = queue.shift(); busy = true; if (sounds) { sounds.pause(); } awaiting = false; errorText = ''; present();
    Promise.resolve(HogCrossDice.update(state.dice, state.rollId)).then(function () { busy = false; present(); finalise(); drain(); });
  }
  function receive(next) {
    var nextKey = key(next);
    if (nextKey === lastKey) { if (state && !queue.length) { state.turnDeadline = next.turnDeadline; clock(); if (!busy) { finalise(); } } return; }
    lastKey = nextKey; queue.push(next); drain();
  }
  el('roll').addEventListener('click', function () { if (state.phase === 'roll' && state.turn === 'you') { request(function () { return HogCrossTransport.roll(); }); } });
  el('pass').addEventListener('click', function () { if (state.phase === 'white' && state.canRespondWhite) { request(function () { return HogCrossTransport.passWhite(); }); } else if (state.phase === 'colour' && state.turn === 'you') { request(function () { return HogCrossTransport.passColour(); }); } });
  HogResignConfirmation.attach(el('resign'), function () { return request(function () { return HogCrossTransport.resign(); }); });
  el('play-again').addEventListener('click', function () { if (state && complete(state)) { HogCrossTransport.replay(); } });
  HogCrossTransport.onState(receive); HogCrossTransport.onError(function (error) { if (sounds && state && !complete(state)) { sounds.error(); } awaiting = false; errorText = error.message || 'Das war gerade nicht möglich.'; present(); });
  HogCrossSheet.navigation(); setInterval(clock, 500); HogCrossTransport.connect();
}());
