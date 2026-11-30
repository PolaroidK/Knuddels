// Verbindet den gemeinsamen Wiedergabevertrag mit der eigenen Leiter-Brettansicht.
(function () {
  var sounds = window.HogGameSounds && HogGameSounds.create();
  var state, busy = false, resultId, errorText = '', connectTimer, connectAttempts = 0, confirmation, viewId;
  function byId(name) { return document.getElementById(name); }
  var viewport = HogBoardViewport.create({ viewport: byId('board-viewport'), board: byId('board'), smaller: byId('zoom-out'), larger: byId('zoom-in'), fit: byId('zoom-fit'), hint: byId('board-hint'), point: HogLeiterGeometry.point });
  HogLeiterAnimation.track(viewport.reveal);
  function ended() { return state && (state.phase === 'finished' || state.resigned); }
  function canRoll(visual) { return visual.phase === 'roll' && visual.turn === 'you' && !visual.resigned && (!visual.turnDeadline || Date.now() < visual.turnDeadline); }
  function status() { if (busy) { return 'Der Zug wird gezeigt …'; } if (state.turn === 'you') { return canRoll(state) ? 'Würfeln' : 'Zugzeit abgelaufen · Der automatische Wurf folgt.'; } return (state.turnNick || 'Die andere Person') + ' ist am Zug.'; }
  function clock() {
    var element = byId('clock'); element.hidden = !state || busy || ended() || state.turn !== 'you' || !state.turnDeadline;
    if (!element.hidden) { element.textContent = Math.max(0, Math.ceil((state.turnDeadline - Date.now()) / 1000)) + ' s'; byId('roll').disabled = !canRoll(state); byId('turn').textContent = status(); }
  }
  function players() {
    var root = byId('players'); root.textContent = '';
    state.players.forEach(function (player) {
      var card = document.createElement('button'), image = document.createElement('img'), name = document.createElement('b'), field = document.createElement('small');
      card.type = 'button'; card.className = 'player-card' + (!ended() && player.id === state.turnPlayer ? ' active-player' : ''); card.disabled = ended();
      card.setAttribute('aria-label', player.nick + ', ' + HogLeiterBoard.field(player.position) + ', auf dem Brett anzeigen');
      image.src = HogLeiterBoard.picture(player.colour); image.alt = ''; name.textContent = player.nick + (player.id === state.self ? ' · Du' : player.computer && !/\(KI/.test(player.nick) ? ' · KI' : ''); name.title = player.nick;
      field.textContent = player.active ? HogLeiterBoard.field(player.position) : 'Aufgegeben'; card.appendChild(image); card.appendChild(name); card.appendChild(field);
      card.onclick = function () { viewport.focus(player.position); }; root.appendChild(card);
    });
  }
  function result() {
    var scene = byId('result'), winner = state.players.filter(function (player) { return player.id === state.winnerPlayer; })[0], own = state.players.filter(function (player) { return player.id === state.self; })[0];
    scene.hidden = !ended() || busy && resultId !== state.id; if (scene.hidden) { return; }
    byId('result-title').textContent = state.resigned ? 'Du hast aufgegeben' : state.winner === 'you' ? 'Du hast gewonnen!' : 'Partie beendet';
    byId('result-detail').textContent = state.resigned && state.phase !== 'finished' ? 'Die anderen spielen weiter. Du kannst zur Lobby zurückkehren.' : (winner ? winner.nick : 'Die andere Person') + ' gewinnt Knuddelleiter.';
    byId('result-figure').src = HogLeiterBoard.picture(state.resigned && own ? own.colour : winner ? winner.colour : state.turnColour);
    if (resultId !== state.id) { resultId = state.id; if (window.HogDefeat) { HogDefeat.forWinner(state); } HogVictory.playForWinner(state, { container: scene, sound: !!(window.Client && Client.pageData && Client.pageData.sound) }); }
  }
  function paint(next, locked, animating) {
    state = next; busy = locked; if (sounds) { if (locked) { sounds.pause(); } else { sounds.update({id:state.id,active:!ended(),myTurn:state.turn === 'you',deadline:state.turnDeadline,restored:state.restore}); } } byId('loading').hidden = true; byId('game').hidden = false;
    byId('controls').hidden = ended(); byId('turn').hidden = ended() || !!errorText; byId('turn').textContent = ended() ? '' : status(); byId('roll').hidden = ended(); byId('roll').disabled = busy || !canRoll(state);
    byId('resign').hidden = ended(); byId('resign').disabled = busy; byId('notice').hidden = busy || ended() || !state.lastRoll;
    byId('notice').textContent = busy || ended() || !state.lastRoll ? '' : (state.lastRoll.automatic ? 'Automatisch · ' : '') + state.lastRoll.nick + ' · ' + state.lastRoll.value;
    byId('history').textContent = (state.diceHistory || []).slice(-12).map(function (roll) { return roll.nick + ': ' + roll.value; }).join(' · '); byId('history').title = byId('history').textContent;
    byId('action-error').hidden = !errorText || ended(); byId('action-error').textContent = ended() ? '' : errorText;
    if (!animating) { HogLeiterBoard.render(byId('board'), state); } players(); clock(); if (ended() && confirmation) { confirmation.reset(); } result();
    if (viewId !== state.id) { viewId = state.id; viewport.reset(); var own = state.players.filter(function (player) { return player.id === state.self; })[0]; if (own) { viewport.reveal(HogLeiterGeometry.point(own.position)); } } else { viewport.refresh(); }
  }
  function animate(visual, event, done) {
    var actor = visual.players.filter(function (player) { return player.id === event.player; })[0];
    if (visual.resigned) { HogLeiterAnimation.wait(0, done); return; }
    if (event.type === 'roll') { HogDiceArena.roll({ board: byId('board-viewport'), values: [event.dice], colours: actor.colour, onDone: function () { HogLeiterAnimation.wait(0, function () { HogDiceArena.clear(); done(); }); } }); }
    else if (['move', 'ladder', 'chute'].indexOf(event.type) >= 0) { var landed = window.HogSound && HogSound.cue('piece-place'); HogLeiterBoard.animate(byId('board'), visual, event, function () { if (landed) { landed(); } done(); }); }
    else if (event.type === 'overshoot') { HogLeiterBoard.announce(byId('board'), event, done); }
    else { HogLeiterAnimation.wait(180, done); }
  }
  var playback = HogEventPlayback.create({ render: paint, apply: HogLeiterEventState.apply, animate: animate,
    accepts: function (visual, action) { return !visual.resigned && visual.phase !== 'finished' && (action === 'resign' || canRoll(visual)); },
    error: function (message) { if (sounds && state && !ended()) { sounds.error(); } errorText = message; byId('turn').hidden = true; byId('action-error').textContent = message; byId('action-error').hidden = false; }
  });
  byId('roll').onclick = function () { errorText = ''; playback.request(HogLeiterTransport.roll, 'roll'); };
  confirmation = HogResignConfirmation.attach(byId('resign'), function () { return playback.request(HogLeiterTransport.resign, 'resign'); });
  byId('replay').onclick = function () { HogDiceArena.clear(); HogLeiterTransport.replay(); };
  HogLeiterTransport.onState(function (next) { if (connectTimer) { clearTimeout(connectTimer); connectTimer = null; } errorText = ''; playback.receive(next); }); HogLeiterTransport.onError(playback.error);
  function connect() { if (state) { return; } HogLeiterTransport.connect(); connectAttempts++; if (connectAttempts < 5) { connectTimer = setTimeout(connect, 700); } }
  HogRuntimeActivity.interval(clock, 250); connect();
}());
