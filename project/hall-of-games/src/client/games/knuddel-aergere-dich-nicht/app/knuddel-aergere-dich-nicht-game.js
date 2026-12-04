// Verbindet serverentschiedene Spielereignisse mit Brett, Eingaben und gemeinsamen HOG-Komponenten.
(function () {
  var sounds = window.HogGameSounds && HogGameSounds.create();
  function byId(id) { return document.getElementById(id); }
  var state, busy = false, errorText = '', shownRoll = null, resultId = null, autoKey = null, confirmation, retry, attempts = 0;
  function ended() { return state && state.phase === 'finished'; }
  function status(animating) {
    if (busy) { return animating ? 'Zug wird angezeigt' : 'Aktion wird übernommen'; }
    if (state.turn !== 'you') { return state.turnNick + ' ist am Zug.'; }
    return state.phase === 'roll' ? 'Würfeln' : 'Leuchtenden Knuddel wählen';
  }
  function information(animating) {
    var final = ended(), note = byId('roll-note');
    byId('turn').hidden = final || !!errorText; byId('turn').textContent = final ? '' : status(animating);
    note.hidden = final || busy || state.turn !== 'you' || state.phase !== 'roll';
    note.textContent = note.hidden ? '' : 'Würfe: ' + state.rollsLeft;
    byId('action-error').hidden = final || !errorText; byId('action-error').textContent = final ? '' : errorText;
  }
  function wait(duration, done) {
    var elapsed = 0, loop = HogRuntimeActivity.animation(function (now, delta) { elapsed += delta; if (elapsed < duration) { return true; } done(); return false; }); loop.start();
  }
  function requestMove(tokenId) { errorText = ''; playback.request(function () { return HogAergereTransport.move(tokenId); }, 'move'); }
  function autoMove() {
    var key;
    if (busy || ended() || state.turn !== 'you' || state.phase !== 'move' || state.legal.length !== 1) { return; }
    key = state.id + ':' + state.eventSeq + ':' + state.legal[0]; if (autoKey === key) { return; } autoKey = key;
    wait(420, function () { if (!busy && !ended() && state.turn === 'you' && state.phase === 'move' && autoKey === key) { requestMove(state.legal[0]); } });
  }
  function players() {
    var root = byId('players'); root.textContent = '';
    state.players.forEach(function (player) {
      var card = document.createElement('article'), image = document.createElement('img'), name = document.createElement('b'), progress = document.createElement('small');
      card.className = 'player-card colour-' + player.colour + (!ended() && player.id === state.turnPlayer ? ' active-player' : '');
      image.src = HogAergereBoard.picture(player.colour); image.alt = ''; name.textContent = player.nick + (player.id === state.self ? ' · Du' : player.computer && !/\(KI/.test(player.nick) ? ' · KI' : ''); name.title = name.textContent;
      progress.textContent = player.place ? 'Platz ' + player.place + ' erreicht' : player.home + ' im Haus · ' + player.goal + ' / 4 im Ziel';
      card.appendChild(image); card.appendChild(name); card.appendChild(progress); root.appendChild(card);
    });
  }
  function clock() {
    var clock = byId('clock'); clock.hidden = !state || busy || ended() || state.turn !== 'you' || !state.turnDeadline;
    if (!clock.hidden) { clock.textContent = Math.max(0, Math.ceil((state.turnDeadline - Date.now()) / 1000)) + ' s'; }
  }
  function result() {
    var scene = byId('result'), winner; scene.hidden = !ended() || busy;
    if (scene.hidden) { return; }
    winner = state.players.filter(function (player) { return player.id === state.winnerPlayer; })[0];
    byId('result-title').textContent = state.winner === 'you' ? 'Du hast gewonnen!' : state.abandoned ? 'Partie abgebrochen' : 'Partie beendet';
    byId('result-detail').textContent = state.notice; byId('result-figure').src = HogAergereBoard.picture(winner ? winner.colour : state.turnColour);
    if (resultId !== state.id) { resultId = state.id; if (window.HogDefeat) { HogDefeat.forWinner(state); } HogVictory.playForWinner(state, { container: scene, sound: !!(window.Client && Client.pageData && Client.pageData.sound) }); }
  }
  function paint(next, locked, animating) {
    var last; state = next; busy = locked; if (sounds) { if (locked) { sounds.pause(); } else { sounds.update({id:state.id,active:!ended(),myTurn:state.turn === 'you',deadline:state.turnDeadline,restored:state.restore}); } } byId('loading').hidden = true; byId('game').hidden = false;
    information(animating);
    byId('roll').hidden = ended(); byId('roll').disabled = busy || state.turn !== 'you' || state.phase !== 'roll';
    byId('resign').hidden = ended(); byId('resign').disabled = busy; byId('dice').hidden = ended();
    byId('board-hint').hidden = true;
    players(); clock();
    if (!animating) {
      HogAergereBoard.render(byId('board'), state, requestMove, !busy);
      last = state.lastRoll;
      if (last && shownRoll !== state.id + ':' + last.seq) { shownRoll = state.id + ':' + last.seq; HogDiceArena.show(byId('dice'), [last.dice], { colours: last.colour }); }
    }
    if (ended() && confirmation) { confirmation.reset(); }
    result(); autoMove();
  }
  function animate(visual, event, done) {
    var actor = visual.players.filter(function (player) { return player.id === event.player; })[0];
    if (event.type === 'roll') {
      HogDiceArena.roll({ board: byId('board-viewport'), tray: byId('dice'), values: [event.dice], colours: actor.colour, onDone: function () { wait(0, function () { HogDiceArena.clear(); done(); }); } });
    } else if (event.type === 'move' || event.type === 'hit') {
      var landed = window.HogSound && HogSound.cue(event.type === 'hit' ? 'piece-capture' : 'piece-place');
      HogAergereBoard.animate(byId('board'), visual, event, function () {
        if (landed) { landed(); }
        if (event.type !== 'hit') { done(); return; }
        byId('turn').textContent = event.notice; wait(900, done);
      });
    }
    else { wait(180, done); }
  }
  var playback = HogEventPlayback.create({
    render: paint, apply: HogAergereEventState.apply, animate: animate,
    accepts: function (visual, action) { return visual.phase !== 'finished' && (action === 'resign' || visual.turn === 'you' && (action === 'move' ? visual.phase === 'move' : visual.phase === 'roll')); },
    error: function (message) { if (sounds && state && !ended()) { sounds.error(); } errorText = message; if (state) { information(false); } }
  });
  byId('roll').onclick = function () { errorText = ''; playback.request(HogAergereTransport.roll, 'roll'); };
  confirmation = HogResignConfirmation.attach(byId('resign'), function () { return playback.request(HogAergereTransport.resign, 'resign'); });
  byId('replay').onclick = function () { HogDiceArena.clear(); HogAergereTransport.replay(); };
  HogAergereTransport.onState(function (next) { if (retry) { clearTimeout(retry); retry = null; } errorText = ''; playback.receive(next); });
  HogAergereTransport.onError(playback.error);
  function connect() { if (state) { return; } HogAergereTransport.connect(); attempts += 1; if (attempts < 5) { retry = setTimeout(connect, 700); } }
  HogRuntimeActivity.interval(clock, 250); connect();
}());
