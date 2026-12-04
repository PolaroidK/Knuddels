// Ordnet Serverstände, Eingaben und die tatsächlichen 3D-Animationsabschlüsse.
(function () {
  var sounds = window.HogGameSounds && HogGameSounds.create();
  var state = null, renderer = null, queue = [], playing = false, actorTurn = null, awaiting = false, deciding = false, errorText = '', engineKey = null, engineMove = null, expected = null, receivedKey = null, input, confirmation;
  var board = document.getElementById('board');
  function locked() { return playing || awaiting || queue.length > 0; }
  function canChoose() { return renderer && state && state.phase === 'active' && state.turn === 'you' && !locked() && !deciding; }
  function keyFor(value) { return value.id + ':' + value.moves.length + ':' + value.phase + ':' + (value.drawOffer || ''); }
  function paint() { if (state) { HogChessView.paint(state, { busy: locked(), activeTurn: playing ? actorTurn : state.turn, awaiting: awaiting, deciding: deciding, selected: input.selected(), error: errorText }); } }
  function fail(error) { if (sounds && state && state.phase === 'active') { sounds.error(); } awaiting = false; expected = null; deciding = false; errorText = error && error.message || 'Das war gerade nicht möglich.'; paint(); }
  function request(work) {
    var sent;
    if (!state || state.phase !== 'active' || locked() || deciding) { return false; }
    awaiting = true; expected = keyFor(state); errorText = ''; paint();
    try { sent = work(); } catch (error) { sent = false; }
    if (sent === false) { fail({ message: 'Die Aktion konnte nicht gesendet werden. Bitte versuche es erneut.' }); }
    return sent !== false;
  }
  function submit(move) {
    if (!canChoose()) { return false; }
    function send(promotion) { return request(function () { return HogSchachTransport.move(move.from, move.to, promotion); }); }
    if (Math.abs(state.board[move.from]) !== 1 || move.to >= 8 && move.to <= 55) { return send(move.promotion); }
    deciding = true; paint();
    HogChessPromotion.choose(state.side, function (promotion) { deciding = false; send(promotion); }, function () { deciding = false; paint(); });
    return true;
  }
  function engine() {
    var key, ready, started;
    if (!state || !renderer || locked() || errorText || state.phase !== 'active' || !state.computer || state.turn !== 'opponent' || !window.HogChessEngine) { return; }
    key = state.id + ':' + state.moves.length;
    // Ein fertiger Computerzug wartet auch eine noch ausstehende Remisaktion ab.
    if (engineMove && engineMove.key === key) {
      ready = engineMove.move; engineMove = null;
      if (!request(function () { return HogSchachTransport.computerMove(ready); })) { fail({ message: 'Der Computerzug konnte nicht gesendet werden. Bitte öffne die Partie erneut.' }); }
      return;
    }
    if (engineKey === key) { return; } engineKey = key;
    started = HogChessEngine.choose(state, function (move) {
      if (state && key === state.id + ':' + state.moves.length && state.phase === 'active' && state.turn === 'opponent') {
        if (!move) { fail({ message: 'Der Computerzug konnte nicht berechnet werden. Bitte öffne die Partie erneut.' }); return; }
        engineMove = { key: key, move: move };
      }
      else if (engineKey === key) { engineKey = null; }
      engine();
    });
    if (started === false) { engineKey = null; }
  }
  async function drain() {
    if (playing || !renderer || !queue.length) { return; }
    var next = queue.shift(), changed = !state || state.id !== next.id || state.moves.length !== next.moves.length || state.phase !== next.phase || state.turn !== next.turn;
    var landed = state && state.id === next.id && next.moves.length > state.moves.length && !next.restore && window.HogSound ? HogSound.cue(next.captured.length > state.captured.length ? 'piece-capture' : 'piece-place') : null;
    if (sounds) { sounds.pause(); }
    actorTurn = state && state.turn; state = next; playing = true; if (changed) { input.reset(); } paint();
    try { await renderer.update(state, input.selected()); }
    catch (error) { playing = false; fail({ message: 'Der Zug konnte nicht vollständig angezeigt werden. Bitte öffne die Partie erneut.' }); return; }
    playing = false; if (landed) { landed(); } paint();
    if (queue.length) { drain(); return; }
    if (sounds) { sounds.update({id:state.id,active:state.phase === 'active',myTurn:state.turn === 'you',deadline:state.soundDeadline,restored:state.restore}); }
    if (state.phase === 'finished') { confirmation.reset(); HogChessView.result(state); } else { engine(); }
  }
  function receive(next) {
    var last = queue[queue.length - 1], latest = last || state;
    if (!next || latest && next.id === latest.id && (next.moves.length < latest.moves.length || latest.phase === 'finished' && next.phase !== 'finished')) { return; }
    // Die eigene Restzeit wird beim Empfang verankert und durch reine Uhrstände nicht verlängert.
    next.soundDeadline = next.turn === 'you' && next.player.clock !== null ? latest && latest.id === next.id && latest.moves.length === next.moves.length && latest.turn === next.turn ? latest.soundDeadline : Date.now() + next.player.clock : 0;
    if (deciding && (next.phase === 'finished' || state && next.id !== state.id)) { deciding = false; document.getElementById('promotion-dialog').close(); }
    if (awaiting && keyFor(next) !== expected) { awaiting = false; expected = null; }
    if (receivedKey !== keyFor(next)) { errorText = ''; receivedKey = keyFor(next); }
    if (last && last.id === next.id && last.moves.length === next.moves.length && last.phase === next.phase) { queue[queue.length - 1] = next; }
    else { queue.push(next); }
    drain();
  }
  function selection() { if (!playing && !awaiting && !deciding) { errorText = ''; } paint(); if (renderer && state && !playing) { renderer.update(state, input.selected()); } }
  input = HogChessInput.attach(board, function () { return state; }, submit, { canChoose: canChoose, onSelection: selection });
  confirmation = HogResignConfirmation.attach(document.getElementById('resign'), function () { return request(HogSchachTransport.resign); });
  document.getElementById('draw').onclick = function () { request(HogSchachTransport.draw); };
  document.getElementById('decline-draw').onclick = function () { request(HogSchachTransport.decline); };
  document.getElementById('result-replay').onclick = HogSchachTransport.replay;
  document.getElementById('copy-pgn').onclick = function () {
    var button = this;
    if (state && navigator.clipboard) { navigator.clipboard.writeText(HogChessMoves.pgn(state)).then(function () { button.textContent = 'Kopiert'; }, function () { fail({ message: 'Das Partieprotokoll konnte nicht kopiert werden.' }); }); }
  };
  document.getElementById('close').onclick = function () { window.close(); };
  HogChessBoard.camera(document.getElementById('camera'));
  window.HogChessUi = { ready: function (nextRenderer) { renderer = nextRenderer; drain(); }, chooseSquare: input.chooseSquare };
  HogSchachTransport.onState(receive); HogSchachTransport.onError(fail); HogSchachTransport.connect();
}());
