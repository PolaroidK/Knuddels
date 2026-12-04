// Verbindet den Rennablauf mit gemeinsamer Würfelarena, Aufgabe und HOG-Gewinnanzeige.
(function () {
  var sounds = window.HogGameSounds && HogGameSounds.create();
  function element(id) { return document.getElementById(id); }
  var state, busy = false, errorText = '', resultId = null, confirmation, retry, attempts = 0;
  function ended() { return state && (state.phase === 'finished' || state.resigned); }
  function status() {
    if (busy) { return 'Der Zug wird gezeigt …'; }
    if (state.phase === 'draft') { return state.turn === 'you' ? 'Wähle deine freie Rennbahn.' : state.turnNick + ' wählt eine Bahn.'; }
    return state.turn === 'you' ? '2 Würfel werfen' : state.turnNick + ' ist am Zug.';
  }
  function players() {
    var root = element('players'); root.textContent = '';
    state.players.forEach(function (player) {
      var icon = document.createElement('img'), card = document.createElement('article'), name = document.createElement('b'), progress = document.createElement('small');
      card.className = 'race-player' + (!ended() && player.id === state.turnPlayer ? ' active-player' : '') + (!player.active ? ' inactive-player' : '');
      name.textContent = player.nick + (player.id === state.self ? ' · Du' : player.computer && !/\(KI/.test(player.nick) ? ' · KI' : ''); name.title = name.textContent;
      progress.textContent = player.lane ? 'Bahn ' + player.lane + ' · ' + player.position + ' / ' + (window.HogRennenLanes[player.lane].slots.length - 1) + ' Treffer' : 'Bahn noch offen';
      icon.src = HogRennenBoard.picture(player.colour); icon.alt = ''; card.appendChild(icon); card.appendChild(name); card.appendChild(progress); root.appendChild(card);
    });
  }
  function lanes() {
    var root = element('lane-picker'); root.textContent = ''; root.hidden = state.phase !== 'draft' || ended();
    if (root.hidden) { return; }
    state.lanes.forEach(function (lane) {
      var button = document.createElement('button'); button.type = 'button'; button.className = 'lane-choice';
      button.disabled = !!lane.owner || busy || state.turn !== 'you'; button.textContent = 'Bahn ' + lane.sum + ' · ' + lane.length + ' Treffer' + (lane.owner ? ' · vergeben' : '');
      button.onclick = function () { errorText = ''; playback.request(function () { return HogRennenTransport.lane(lane.sum); }); }; root.appendChild(button);
    });
  }
  function clock() {
    var clock = element('clock'); clock.hidden = !state || busy || ended() || state.turn !== 'you' || !state.turnDeadline;
    if (!clock.hidden) { clock.textContent = Math.max(0, Math.ceil((state.turnDeadline - Date.now()) / 1000)) + ' s'; }
  }
  function result() {
    var scene = element('result'), winner = state.players.filter(function (player) { return player.id === state.winnerPlayer; })[0];
    scene.hidden = !ended() || busy;
    if (scene.hidden) { return; }
    element('result-title').textContent = state.resigned ? 'Du hast aufgegeben' : state.winner === 'you' ? 'Rennen gewonnen!' : 'Rennen beendet';
    element('result-detail').textContent = state.resigned && state.phase !== 'finished' ? 'Dein Knuddel ist aus dem Rennen. Die anderen spielen weiter.' : state.notice;
    element('result-figure').src = HogRennenBoard.picture(winner ? winner.colour : state.players.filter(function (player) { return player.id === state.self; })[0].colour);
    if (resultId !== state.id) { resultId = state.id; if (window.HogDefeat) { HogDefeat.forWinner(state); } HogVictory.playForWinner(state, { container: scene, sound: !!(window.Client && Client.pageData && Client.pageData.sound) }); }
  }
  function paint(next, locked, animating) {
    state = next; busy = locked; if (sounds) { if (locked) { sounds.pause(); } else { sounds.update({id:state.id,active:!ended(),myTurn:state.turn === 'you',deadline:state.turnDeadline,restored:state.restore}); } }
    element('loading').hidden = true; element('game').hidden = false;
    element('turn').hidden = ended() || !!errorText; element('turn').textContent = ended() ? '' : status();
    element('roll').hidden = state.phase !== 'roll' || ended(); element('roll').disabled = busy || state.turn !== 'you';
    element('resign').hidden = ended(); element('resign').disabled = busy;
    element('action-error').hidden = !errorText || ended(); element('action-error').textContent = ended() ? '' : errorText;
    players(); lanes(); clock(); if (!animating) { HogRennenBoard.render(element('runners'), state); }
    if (ended() && confirmation) { confirmation.reset(); }
    result();
  }
  function wait(duration, done) {
    var elapsed = 0, activity = HogRuntimeActivity.animation(function (now, delta) { elapsed += delta; if (elapsed < duration) { return true; } done(); return false; }); activity.start();
  }
  function animate(visual, event, done) {
    var actor = visual.players.filter(function (player) { return player.id === event.player; })[0];
    if (event.type === 'roll') {
      HogDiceArena.roll({ board: element('board'), values: event.dice, colours: actor.colour, onDone: function () { wait(0, function () { HogDiceArena.clear(); done(); }); } });
    } else if (event.type === 'move') {
      var landed = window.HogSound && HogSound.cue('piece-place');
      HogRennenBoard.animate(element('runners'), visual, event, function () {
        if (landed) { landed(); }
        element('turn').textContent = actor.nick + ' · Treffer auf Bahn ' + event.lane + ' · ' + event.to + ' / ' + (HogRennenLanes[event.lane].slots.length - 1);
        wait(1200, done);
      });
    } else if (event.type === 'miss') { element('turn').textContent = event.notice; wait(1200, done); }
    else { wait(event.type === 'draftPick' ? 410 : 140, done); }
  }
  var playback = HogRennenPlayback.create({ render: paint, apply: HogRennenEventState.apply, animate: animate, error: function (message) { if (sounds && state && !ended()) { sounds.error(); } errorText = message; element('turn').hidden = true; element('action-error').textContent = message; element('action-error').hidden = false; } });
  confirmation = HogResignConfirmation.attach(element('resign'), function () { return playback.request(HogRennenTransport.resign, { anyTurn: true }); });
  element('roll').onclick = function () { errorText = ''; playback.request(HogRennenTransport.roll); };
  element('replay').onclick = function () { HogDiceArena.clear(); HogRennenTransport.replay(); };
  HogRennenTransport.onState(function (next) { if (retry) { clearTimeout(retry); retry = null; } errorText = ''; playback.receive(next); });
  HogRennenTransport.onError(playback.error);
  function connect() { if (state) { return; } HogRennenTransport.connect(); attempts += 1; if (attempts < 5) { retry = setTimeout(connect, 700); } }
  HogRuntimeActivity.interval(clock, 250); connect();
}());
