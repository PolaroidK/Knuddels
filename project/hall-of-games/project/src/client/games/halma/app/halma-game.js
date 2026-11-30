// Verbindet Eingaben, geordnete Wiedergabe und die einmalige Brett-Ergebnisszene.
(function () {
  var sounds = window.HogGameSounds && HogGameSounds.create();
  function element(id) { return document.getElementById(id); }
  var state, selected = null, locked = false, resultId = null, confirmation, errorMessage = null;
  var root = element('game'), board = element('board'), turn = element('turn'), resign = element('resign');
  function renderPlayers() {
    var players = element('players'); players.textContent = '';
    state.players.forEach(function (player, index) {
      var card = document.createElement('article'), name = document.createElement('b'), score = document.createElement('small');
      card.className = 'player-card colour-' + player.colour + (state.phase === 'active' && state.turnPlayer === index ? ' active-player' : '');
      name.textContent = player.nick + (index === state.viewer ? ' · Du' : player.computer && !/\(KI/.test(player.nick) ? ' · KI' : ''); name.title = name.textContent;
      score.textContent = player.target + ' / 10 im Ziel'; card.appendChild(name); card.appendChild(score); players.appendChild(card);
    });
  }
  function turnText() {
    var seconds = state.turnDeadline ? Math.max(0, Math.ceil((state.turnDeadline - Date.now()) / 1000)) : null;
    if (locked) { return 'Zug wird ausgeführt …'; }
    return (state.turn === 'you' ? selected !== null ? 'Zielmulde wählen' : 'Knuddel wählen' : state.notice) + (seconds === null ? '' : ' · ' + seconds + ' s');
  }
  function showResult() {
    var scene = element('result'), winner = state.players[state.winnerPlayer];
    if (!locked && sounds) { sounds.update({ id:state.id, active:state.phase==='active', myTurn:state.turn==='you', deadline:state.turnDeadline, restored:state.restore }); }
    if (state.phase !== 'finished' || locked) { scene.hidden = true; return; }
    element('result-title').textContent = state.winner === 'you' ? 'Stern erobert!' : 'Partie beendet';
    element('result-detail').textContent = state.notice;
    element('result-figure').src = HogHalmaBoard.picture(winner ? winner.colour : state.players[0].colour);
    scene.hidden = false;
    if (resultId !== state.id) {
      resultId = state.id; HogHalmaViewport.reset();
      if (window.HogDefeat) { HogDefeat.forWinner(state); }
      HogVictory.playForWinner(state, { container: scene });
    }
  }
  function render(next, busy) {
    var opening = root.hidden;
    state = next; locked = busy; if (busy && sounds) { sounds.pause(); } errorMessage = null; root.hidden = false;
    if (opening) { HogHalmaViewport.refresh(); }
    if (state.phase !== 'active' || !(state.legal || []).some(function (entry) { return entry.token === selected; })) { selected = null; }
    renderPlayers(); turn.textContent = state.phase === 'finished' && !locked ? '' : turnText(); turn.hidden = state.phase === 'finished' && !locked;
    element('board-hint').hidden = true;
    resign.hidden = state.phase !== 'active'; resign.disabled = locked;
    if (state.phase !== 'active' && confirmation) { confirmation.reset(); }
    HogHalmaBoard.render(board, state, selected, {
      locked: locked,
      select: function (token) { if (!locked) { selected = selected === token ? null : token; render(state, false); } },
      move: function (token, to) { playback.request(function () { return HogHalmaTransport.move(token, to); }); }
    });
    showResult();
  }
  var playback = HogHalmaPlayback.create({ render: render, animate: function (next, event, done) { var landed=event.type==='move' && window.HogSound?HogSound.cue('piece-place'):null; HogHalmaBoard.animate(board,next,event,function () { if (landed) { landed(); } done(); }); }, error: function (message) { if (sounds && state && state.phase==='active') { sounds.error(); } errorMessage = message; turn.textContent = message; } });
  confirmation = HogResignConfirmation.attach(resign, function () { return playback.request(HogHalmaTransport.resign, { anyTurn: true }); });
  element('replay').onclick = HogHalmaTransport.replay;
  HogHalmaTransport.onState(function (packet) {
    try { playback.accept(HogHalmaState.expand(packet)); }
    catch (error) { playback.error({ message: 'Der Spielstand konnte nicht gelesen werden. Bitte öffne die Partie erneut.' }); }
  });
  HogHalmaTransport.onError(playback.error);
  window.setInterval(function () { if (state && state.phase === 'active' && state.turnDeadline && !locked && !errorMessage) { turn.textContent = turnText(); } }, 250);
  HogHalmaTransport.connect();
}());
