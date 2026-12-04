(function () {
  var table = window.HogPoolTable.create(document.getElementById('pool-table'));
  var match = null;
  var awaitingStart = false;
  var gameView = document.getElementById('game-view');
  var playAgain = document.getElementById('play-again');
  var resultScene = HogBoardResult.create({ board: document.getElementById('pool-table'), actions: [playAgain] });
  var feedback = HogPoolFeedback.create(resultScene, { changed: function () {
    gameView.dataset.feedback = 'foul';
    document.getElementById('match-status').textContent = '';
    document.getElementById('pool-turn').hidden = true;
    document.getElementById('shot-help').hidden = true;
    updateControls();
  }, apply: function (state) { gameView.dataset.feedback = ''; showMatch(state); }, released: function () { computerShot.startPending(); } });
  var touchShoot = document.getElementById('touch-shot');
  var resign = document.getElementById('resign');
  var lobbyClose = document.getElementById('lobby-close');
  var pendingState = null;
  var pendingOutcomes = {};
  var nextClientShotId = 1;
  var ownShotIds = {};
  var lastAimAt = 0;
  var lastAim = '';
  var declarations = window.HogShotDeclarations.create(document.getElementById('shot-declarations'));
  var breakChoice = document.getElementById('break-choice');

  function showStatus(message) { document.getElementById('status').textContent = message; document.getElementById('match-status').textContent = message; }

  function showStats(stats) { if (!feedback.isActive()) { showStatus(stats.status); } }

  function yourTurn() {
    return match && match.phase === 'active' && match.turn === 'you';
  }

  function updateControls() {
    var seconds = match && match.turnDeadline ? Math.max(0, Math.ceil((match.turnDeadline - Date.now()) / 1000)) : 0;
    var rolling = match && match.rolling || table.isRolling();
    var canShoot = yourTurn() && !rolling && !awaitingStart && !feedback.isActive() && (!match.turnDeadline || match.turnDeadline > Date.now());
    var hand = match && match.ballInHand && table.isBallInHand();
    table.setInteractionEnabled(canShoot);
    if (touchShoot) { touchShoot.hidden = !!(match && match.phase === 'finished'); touchShoot.disabled = !table.canCharge(); }
    declarations.update(match, canShoot);
    resign.hidden = !match || match.phase !== 'active';
    resign.disabled = !match || match.phase !== 'active' || feedback.isActive() || poolResign && poolResign.isPending();
    if (match && match.phase === 'finished') { document.getElementById('shot-help').textContent = ''; return; }
    document.getElementById('shot-help').textContent = rolling ? 'Stoß läuft – warte bis alle Kugeln ruhen.' : match && match.breakChoice ? 'Anstoß fortsetzen' : hand ? (match.ballInHandHead ? 'Weiße im Kopffeld platzieren' : 'Weiße platzieren') : canShoot ? 'Ziele und stoße' : awaitingStart ? 'Stoß wird übertragen …' : yourTurn() ? 'Zugzeit abgelaufen' : '';
  }

  function showMatch(state) {
    if (state.feedback) { state = Object.assign({}, state, { notice: '' }); }
    match = state; poolResign.reset(); HogPoolMatchView.render(state, resultScene);
    table.setEightTarget(state.eightTarget);
    table.setBallInHand(state.phase === 'active' && state.ballInHand, state.ballInHandHead);
    if (state.phase === 'active' && !state.board) { table.reset('eight'); }
    if (state.board && !table.isRolling() && !table.matchesBoard(state.board)) { table.loadBoard(state.board, true); }
    updateControls();
  }
  function presentState(state) {
    if (!match && state.feedback) { showMatch(Object.assign({}, state, { rolling: true })); }
    if (!feedback.offer(state)) { showMatch(state); }
  }

  function finishShot(shotId, outcome) {
    if (!outcome) { return; }
    if (String(shotId).indexOf('client-') === 0) { pendingOutcomes[shotId] = outcome; return; }
    if (computerShot.isActive()) { computerShot.finish(); HogMatchTransport.finishComputerShot(shotId, outcome); }
    else if (yourTurn()) { HogMatchTransport.finishShot(shotId, outcome); }
  }

  table.onUpdate(showStats);
  table.onShotRequest(function (data) {
    if (!yourTurn()) { return; }
    data = declarations.append(data, match); data.clientShotId = 'client-' + nextClientShotId++; ownShotIds[data.clientShotId] = true;
    awaitingStart = true;
    table.playShot(data);
    if (!HogMatchTransport.startShot(data)) { awaitingStart = false; table.cancelShot(); }
    updateControls();
  });
  table.onShotEnd(function (shotId, outcome) {
    finishShot(shotId, outcome);
    if (pendingState) { presentState(pendingState); pendingState = null; }
    if (!feedback.isActive()) { computerShot.startPending(); }
  });
  table.onAim(function (data) {
    if (touchShoot) { touchShoot.disabled = !table.canCharge(); }
    var now = Date.now(), key = [data.dx.toFixed(3), data.dy.toFixed(3), Math.round(data.power), Math.round(data.cueX), Math.round(data.cueY)].join(':');
    if (!yourTurn() || feedback.isActive() || now - lastAimAt < 200 || key === lastAim) { return; }
    lastAimAt = now; lastAim = key; HogMatchTransport.aim(data);
  });
  HogMatchTransport.onState(function (state) {
    awaitingStart = false;
    if (state.phase === 'finished') { feedback.stop(); gameView.dataset.feedback = ''; computerShot.stop(); table.cancelShot(); showMatch(state); return; }
    if (computerShot.isActive()) { return; }
    if (table.isRolling()) { pendingState = state; return; }
    presentState(state);
  });
  HogMatchTransport.onShot(function (shot) { var accepted = table.acceptShot(shot), own = !!(shot.clientShotId && ownShotIds[shot.clientShotId]), outcome = pendingOutcomes[shot.clientShotId]; if (own) { delete ownShotIds[shot.clientShotId]; } awaitingStart = false; if (match) { match.rolling = true; match.turnDeadline = 0; if (window.HogGameHud) { window.HogGameHud.update(match); } } if (!accepted && !own) { if (shot.board) { table.loadBoard(shot.board, true); } table.playShot(shot); } if (outcome) { delete pendingOutcomes[shot.clientShotId]; finishShot(shot.shotId, outcome); } updateControls(); });
  HogMatchTransport.onAim(function (data) { if (!yourTurn() && !table.isRolling()) { table.opponent(data); } });
  HogMatchTransport.onComputerShot(function (shot) {
    if (table.isRolling() || feedback.isActive()) { computerShot.queue(shot); return; }
    computerShot.start(shot);
  });
  HogMatchTransport.onError(function (error) {
    awaitingStart = false; poolResign.reset(); table.cancelShot();
    table.setBallInHand(match && match.ballInHand, match && match.ballInHandHead);
    document.getElementById('match-status').textContent = error.message;
    updateControls();
  });
  document.getElementById('version').textContent = window.Client && Client.pageData ? 'v' + Client.pageData.version : 'v1.0';
  lobbyClose.addEventListener('click', function () { if (window.HogClientTransport) { HogClientTransport.send(window.HogPoolCloseEvent || 'hog:close-billiard'); } });
  var poolResign = HogPoolResign.attach(resign, HogMatchTransport.resign, updateControls, showStatus);
  var computerShot = HogPoolComputerShot.create(table, updateControls, function (message) { document.getElementById('match-status').textContent = message; }, function () { if (window.HogGameHud) { window.HogGameHud.showToast(); } });
  Array.prototype.forEach.call(breakChoice.querySelectorAll('[data-break-action]'), function (button) { button.addEventListener('click', function () { HogMatchTransport.breakChoice(button.getAttribute('data-break-action')); }); });
  playAgain.addEventListener('click', function () { HogMatchTransport.replay(); });
  setInterval(updateControls, 1000);
  setInterval(function () { if (HogMatchTransport.available()) { HogMatchTransport.ping(); } }, 10000);
  table.reset('eight');
  HogMatchTransport.connect();
}());
