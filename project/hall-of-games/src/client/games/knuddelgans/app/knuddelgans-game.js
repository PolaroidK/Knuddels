// Verbindet den gemeinsamen Wiedergabevertrag mit der eigenen Brettansicht.
(function () {
  var sounds = window.HogGameSounds && HogGameSounds.create();
  var state, busy = false, resultId, errorText = '', retry, attempts = 0, confirmation, viewId;
  function byId(name) { return document.getElementById(name); }
  function ended() { return state && (state.phase === 'finished' || state.resigned); }
  function canRoll(visual) { return visual.phase === 'roll' && visual.turn === 'you' && !visual.resigned && (!visual.turnDeadline || Date.now() < visual.turnDeadline); }
  function status() {
    if (busy) { return 'Der Zug wird gezeigt …'; }
    if (state.turn === 'you') { return canRoll(state) ? (/Gans!/.test(state.notice) ? 'Gans! Du darfst erneut würfeln.' : '2 Würfel werfen') : 'Zugzeit abgelaufen · Der automatische Wurf folgt.'; }
    return (state.turnNick || 'Die andere Person') + ' ist am Zug.';
  }
  function clock() {
    var element = byId('clock'); element.hidden = !state || busy || ended() || state.turn !== 'you' || !state.turnDeadline;
    if (!element.hidden) { element.textContent = Math.max(0, Math.ceil((state.turnDeadline - Date.now()) / 1000)) + ' s'; byId('roll').disabled = !canRoll(state); byId('turn').textContent = status(); }
  }
  function players() {
    var root = byId('players'); root.textContent = '';
    state.players.forEach(function (player) {
      var card = document.createElement('button'), image = document.createElement('img'), name = document.createElement('b'), field = document.createElement('small');
      card.type = 'button'; card.className = 'player-card' + (!ended() && player.id === state.turnPlayer ? ' active-player' : '');
      card.disabled = ended(); card.setAttribute('aria-label', player.nick + ', ' + HogGansBoard.field(player.position) + ', auf dem Brett anzeigen');
      image.src = HogGansBoard.picture(player.colour); image.alt = ''; name.textContent = player.nick + (player.id === state.self ? ' · Du' : player.computer && !/\(KI/.test(player.nick) ? ' · KI' : ''); name.title = player.nick;
      field.textContent = !player.active ? 'Aufgegeben' : HogGansBoard.field(player.position) + (!ended() && (player.position === 31 || player.position === 52) ? ' · wartet' : !ended() && player.skipTurns ? ' · setzt aus' : '');
      card.appendChild(image); card.appendChild(name); card.appendChild(field); card.onclick = function () { if (window.HogGansViewport) { HogGansViewport.focus(player.position); } }; root.appendChild(card);
    });
  }
  function result() {
    var scene = byId('result'), winner = state.players.filter(function (player) { return player.id === state.winnerPlayer; })[0];
    scene.hidden = !ended() || busy && resultId !== state.id; if (scene.hidden) { return; }
    byId('result-title').textContent = state.resigned ? 'Du hast aufgegeben' : state.winner === 'you' ? 'Du hast gewonnen!' : state.winner ? 'Partie beendet' : 'Unentschieden';
    byId('result-detail').textContent = state.resigned && state.phase !== 'finished' ? 'Die anderen spielen weiter. Du kannst zur Lobby zurückkehren.' : state.winner ? winner.nick + ' gewinnt Knuddelgans.' : 'Alle verbliebenen Knuddel warten auf Ablösung.';
    byId('result-figure').src = HogGansBoard.picture(winner ? winner.colour : state.turnColour);
    if (resultId !== state.id) { resultId = state.id; if (window.HogDefeat) { HogDefeat.forWinner(state); } HogVictory.playForWinner(state, { container: scene, sound: !!(window.Client && Client.pageData && Client.pageData.sound) }); }
  }
  function paint(next, locked, animating) {
    state = next; busy = locked; if (sounds) { if (locked) { sounds.pause(); } else { sounds.update({id:state.id,active:!ended(),myTurn:state.turn === 'you',deadline:state.turnDeadline,restored:state.restore}); } } byId('loading').hidden = true; byId('game').hidden = false;
    byId('controls').hidden = ended();
    byId('turn').hidden = ended() || !!errorText; byId('turn').textContent = ended() ? '' : status(); byId('roll').hidden = ended(); byId('roll').disabled = busy || !canRoll(state);
    byId('resign').hidden = ended(); byId('resign').disabled = busy; byId('notice').hidden = busy || ended() || !state.lastRoll;
    byId('notice').textContent = busy || ended() || !state.lastRoll ? '' : (state.lastRoll.automatic ? 'Automatisch · ' : '') + state.lastRoll.nick + ' · ' + state.lastRoll.dice.join(' + ');
    byId('action-error').hidden = !errorText || ended(); byId('action-error').textContent = ended() ? '' : errorText;
    if (!animating) { HogGansBoard.render(byId('board'), state); }
    players(); clock(); if (ended() && confirmation) { confirmation.reset(); } result();
    if (window.HogGansViewport) { if (viewId !== state.id) { viewId = state.id; HogGansViewport.reset(); } else { HogGansViewport.refresh(); } }
  }
  function animate(visual, event, done) {
    var actor = visual.players.filter(function (player) { return player.id === event.player; })[0];
    if (visual.resigned) { HogGansAnimation.wait(0, done); return; }
    if (event.type === 'roll') {
      HogDiceArena.roll({ board: byId('board-viewport'), values: event.dice, colours: actor.colour, onDone: function () { HogGansAnimation.wait(0, function () { HogDiceArena.clear(); done(); }); } });
    } else if (['move', 'gooseMove', 'bridge', 'maze', 'death', 'firstNine', 'release', 'collision'].indexOf(event.type) >= 0) { var landed = window.HogSound && HogSound.cue(event.type === 'death' || event.type === 'collision' ? 'piece-capture' : 'piece-place'); HogGansBoard.animate(byId('board'), visual, event, function () { if (landed) { landed(); } done(); }); }
    else if (HogGansBoard.isAction(event)) { HogGansBoard.announce(byId('board'), event, done); }
    else { HogGansAnimation.wait(180, done); }
  }
  var playback = HogEventPlayback.create({ render: paint, apply: HogGansEventState.apply, animate: animate,
    accepts: function (visual, action) { return !visual.resigned && visual.phase !== 'finished' && (action === 'resign' || canRoll(visual)); },
    error: function (message) { if (sounds && state && !ended()) { sounds.error(); } errorText = message; byId('turn').hidden = true; byId('action-error').textContent = message; byId('action-error').hidden = false; }
  });
  byId('roll').onclick = function () { errorText = ''; playback.request(HogGansTransport.roll, 'roll'); };
  confirmation = HogResignConfirmation.attach(byId('resign'), function () { return playback.request(HogGansTransport.resign, 'resign'); });
  byId('replay').onclick = function () { HogDiceArena.clear(); HogGansTransport.replay(); };
  HogGansTransport.onState(function (next) { if (retry) { clearTimeout(retry); retry = null; } errorText = ''; playback.receive(next); }); HogGansTransport.onError(playback.error);
  function connect() { if (state) { return; } HogGansTransport.connect(); attempts++; if (attempts < 5) { retry = setTimeout(connect, 700); } }
  HogRuntimeActivity.interval(clock, 250); connect();
}());
