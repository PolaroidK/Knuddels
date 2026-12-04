// Ordnet eingehende Tischzustände und hält jede Wurf- und Sicherungsfolge sichtbar.
(function () {
  var sounds = window.HogGameSounds && HogGameSounds.create();
  var state = null, busy = false, queue = [], awaiting = false;
  function present(next, animate) { HogKnuddelzehnRenderer.present(next, { animate: !!animate, locked: busy || awaiting, selection: [] }); }
  function showDice(next) { HogDiceRoll.show(next.currentDice || []); }
  function finish(next) {
    state = next; present(next); showDice(next); awaiting = false;
    if (window.HogDefeat) { HogDefeat.play(next, next.phase === 'finished' && !!next.winnerId && next.winnerId !== next.player.id && !next.personalExit && !next.player.resigned); }
    window.setTimeout(function () { busy = false; if (sounds) { sounds.update({id:state.id,active:state.phase === 'active',myTurn:state.turn === 'you',deadline:state.turnDeadline,outcome:state.phase==='finished' && state.winnerId===state.player.id && !state.personalExit && !state.player.resigned ? 'won' : '',restored:state.restore}); } HogKnuddelzehnInteractions.lock(false); HogKnuddelzehnRenderer.pending(false); drain(); }, next.phase === 'finished' ? 420 : document.getElementById('round-result').hidden ? 0 : 1600);
  }
  function rollState(next) {
    var roll = next.lastRoll, stage = {}, roller;
    Object.keys(next).forEach(function (key) { stage[key] = next[key]; });
    roller = next.players.filter(function (entry) { return entry.id === roll.playerId; })[0];
    stage.phase = 'active'; stage.turnId = roll.playerId; stage.turn = roll.playerId === next.player.id ? 'you' : 'opponent';
    stage.turnNick = roller.nick; stage.turnColour = roll.colour; stage.currentDice = roll.values; stage.securedDice = roll.securedDice; stage.pot = roll.pot; stage.diceCount = roll.diceCount; stage.canRoll = false; stage.notice = '';
    return stage;
  }
  function play(next) {
    var stage = rollState(next);
    HogDiceRoll.play(stage.currentDice, function (_, rolling) { present(stage, rolling); }, function () {}, { surface: document.getElementById('dice'), onSettled: function () { finish(next); } });
  }
  function drain() {
    var next, previous = state, stage, roll;
    if (busy || !queue.length) { return; }
    next = queue.shift(); busy = true; if (sounds) { sounds.pause(); } HogKnuddelzehnInteractions.lock(true); HogKnuddelzehnInteractions.clear();
    roll = next.lastRoll;
    if (roll && roll.token !== (previous && previous.rollToken)) {
      if (previous && previous.turnId === roll.playerId && roll.securedDice.length > (previous.securedDice || []).length) {
        stage = rollState(next); stage.currentDice = []; stage.notice = ''; present(stage, true); showDice(stage);
        window.setTimeout(function () { play(next); }, 420);
      } else { play(next); }
    } else { finish(next); }
  }
  function send(action, indexes) {
    if (busy || awaiting || !state || state.phase !== 'active' || state.turn !== 'you') { return; }
    if (action !== 'roll' && !HogKnuddelzehnInteractions.points((state.currentDice || []).filter(function (_, index) { return indexes.indexOf(index) !== -1; }))) { return; }
    awaiting = true; HogKnuddelzehnInteractions.lock(true); HogKnuddelzehnRenderer.pending(true);
    HogKnuddelzehnTransport[action](indexes);
  }
  HogKnuddelzehnInteractions.bind({
    change: function (indexes) { HogKnuddelzehnRenderer.updateSelection(indexes); },
    roll: function () { if (state && state.canRoll) { send('roll'); } },
    risk: function (indexes) { send('risk', indexes); },
    bank: function (indexes) { send('bank', indexes); },
    resign: function () { if (busy || awaiting || !state || state.phase !== 'active') { return false; } awaiting = true; HogKnuddelzehnInteractions.lock(true); HogKnuddelzehnRenderer.pending(true); return HogKnuddelzehnTransport.resign(); },
    replay: function () { if (state && state.phase === 'finished') { HogKnuddelzehnTransport.replay(); } }
  });
  HogKnuddelzehnTransport.onState(function (next) { queue.push(next); drain(); });
  HogKnuddelzehnTransport.onError(function (error) { if (sounds && state && state.phase === 'active') { sounds.error(); } awaiting = false; HogKnuddelzehnInteractions.lock(busy); HogKnuddelzehnRenderer.pending(busy, error.message || 'Das war gerade nicht möglich.'); });
  document.getElementById('version').textContent = window.Client && Client.pageData ? 'v' + Client.pageData.version : '';
  HogKnuddelzehnTransport.connect();
}());
