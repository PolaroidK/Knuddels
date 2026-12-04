// Ablauf der freien Levelreise. Keine Ranglisten- oder Gewinndaten aus dem Client übernehmen.
(function () {
  var scene = HogKatapultScene.create(), game, input, paused = false, previous = 0, accumulator = 0;
  var shown = false, resultAt = 0, lastRescueAt = 0, lastPhase, lastStatus = null, attempt = 0, attemptId;
  var release = null, releaseSeconds = HogKatapultFlight.releaseSeconds, focusRequested = false, shots = [], progress;
  var levels = HogKatapultLevelCatalog.list(), levelId = levels[0].id, scores = Object.create(null), levelMenu, menuWasPaused;
  var status = document.getElementById('status'), replay = document.getElementById('replay');
  var nextLevel = document.getElementById('next-level'), chooseLevel = document.getElementById('choose-level'), picker = document.getElementById('level-picker');
  var resultCopy = document.createElement('div'), resultTitle = document.createElement('h2'), resultDetail = document.createElement('p');
  resultCopy.hidden = true; resultCopy.setAttribute('role', 'status'); resultCopy.setAttribute('aria-live', 'polite');
  resultTitle.className = 'hog-board-result-title'; resultDetail.className = 'hog-board-result-detail';
  resultCopy.appendChild(resultTitle); resultCopy.appendChild(resultDetail);
  var result = HogBoardResult.create({ board: document.getElementById('stage'), content: resultCopy, actions: [nextLevel, replay, chooseLevel] });
  function resultText() { resultDetail.textContent = game.rescued + ' von ' + game.level.targets + ' gerettet · ' + game.score.toLocaleString('de-DE') + ' Punkte'; }
  function saveResult() {
    var finished = game;
    progress.complete(levelId, shots, game.score, function (score) { if (game === finished) { game.score = score; resultText(); } });
  }
  // Eine statische lokale Vorschau erhält nur die dokumentierten Startdaten, keinen Ereignistransport.
  if (!window.Client) {
    window.Client = { pageData: { rules: HogKatapultGuide } };
    HogChannelTheme.apply({ ground: '#ffffff', ink: '#000000' });
  }
  var hasHost = typeof Client.close === 'function';
  document.getElementById('close').hidden = !hasHost;
  document.getElementById('close').onclick = function () { Client.close(); };
  function allowed() { return game && game.phase === 'aim' && !paused && !release && !(levelMenu && levelMenu.isOpen()); }
  input = HogKatapultInput.create(scene, allowed, function (angle, power) {
    if (allowed()) { release = { angle: angle, power: power, elapsed: 0 }; accumulator = 0; }
  });
  function setPause(value) {
    if (!game || game.phase === 'finished') { return; }
    paused = value; accumulator = 0; previous = 0; input.cancel();
    document.getElementById('stage').classList.toggle('is-paused', paused);
    document.getElementById('pause').setAttribute('aria-pressed', String(paused));
    document.getElementById('pause').textContent = paused ? 'Fortsetzen' : 'Pause';
  }
  document.getElementById('pause').onclick = function () { setPause(!paused); };
  document.addEventListener('visibilitychange', function () { if (document.hidden) { setPause(true); } });
  var resign = HogResignConfirmation.attach(document.getElementById('resign'), function () { if (game) { release = null; setPause(false); game.resign(); } });
  function start(id, restoring) {
    attemptId = Date.now() + ':' + (++attempt);
    levelId = id || levelId; game = HogKatapultMatch.create(levelId); paused = false; release = null; accumulator = 0; previous = 0; lastPhase = null; input.cancel(); input.values.angle = 22;
    shown = false; resultAt = 0; lastRescueAt = 0; result.hide(); replay.hidden = nextLevel.hidden = chooseLevel.hidden = true;
    document.getElementById('level-caption').textContent = 'Level ' + game.level.number + ' · ' + game.level.title;
    document.getElementById('pause').disabled = false; document.getElementById('pause').textContent = 'Pause';
    document.getElementById('pause').setAttribute('aria-pressed', 'false');
    document.getElementById('stage').classList.remove('is-paused');
    document.getElementById('resign').hidden = false; resign.reset(); scene.clear();
    var ammo = document.getElementById('ammunition'); ammo.textContent = '';
    HogKatapultLevel.colours.slice(0, game.level.throws).forEach(function (colour) { var img = document.createElement('img'); img.src = scene.figure(colour); img.alt = ''; ammo.appendChild(img); });
    shots = []; input.lock(false); focusRequested = true;
    if (!restoring) { progress.select(levelId); if (window.HogSound) { HogSound.play('game-start', {key:'knuddelkatapult:' + attemptId}); } }
  }
  replay.onclick = function () { start(levelId); };
  nextLevel.onclick = function () { var next = levels[game.level.number]; if (next) { start(next.id); } };
  levelMenu = HogKatapultLevelMenu.create(function (choice) {
    if (choice && (choice !== levelId || game.phase === 'finished')) { start(choice); }
    else { setPause(menuWasPaused); }
  });
  function openLevels() {
    if (!game || release || game.phase === 'flight' || levelMenu.isOpen()) { return; }
    menuWasPaused = paused; if (game.phase === 'aim') { setPause(true); } levelMenu.open(levelId, scores, progress.text());
  }
  picker.onclick = chooseLevel.onclick = openLevels;
  function render(now) {
    game.consumeEvents().forEach(function (event) {
      if (event.type === 'rescue' || event.type === 'break') { scene.effect(event); }
      if (event.type === 'rescue') { lastRescueAt = now; }
    });
    scene.render(game); input.lock(!allowed());
    var selection = release || input.values, pull = release ? Math.max(0, 1 - release.elapsed / releaseSeconds) : selection.power >= 15 ? 1 : 0;
    scene.preview(selection.angle, selection.power, HogKatapultLevel.colours[Math.min(game.used, game.level.throws - 1)], pull, game.phase === 'aim', game.world.bodies, !release && !paused);
    if (focusRequested && allowed()) { input.focus(); focusRequested = false; }
    document.getElementById('throws').textContent = game.level.throws - game.used;
    document.getElementById('rescued').textContent = game.rescued + ' / ' + game.level.targets;
    picker.disabled = !!release || game.phase === 'flight' || game.phase === 'finished';
    document.getElementById('score').textContent = game.score.toLocaleString('de-DE');
    Array.prototype.forEach.call(document.getElementById('ammunition').children, function (img, i) { img.classList.toggle('spent', i < game.used); });
    if (game.phase === 'aim' && lastPhase === 'flight') { input.cancel(); input.focus(); }
    var text = paused ? 'Pausiert.' : release ? 'Abschuss.' : game.phase === 'flight' ? 'Wurf läuft.' : '';
    if (text !== lastStatus) { status.textContent = text; lastStatus = text; }
    if (game.phase === 'finished' && !resultAt) { resultAt = Math.max(now + 400, lastRescueAt + 1450); resign.reset(); document.getElementById('resign').hidden = true; document.getElementById('pause').disabled = true; if (game.result === 'won') { saveResult(); } }
    if (resultAt && now >= resultAt && !shown) {
      shown = true; replay.hidden = chooseLevel.hidden = false;
      nextLevel.hidden = game.result !== 'won' || game.level.number === levels.length;
      resultTitle.textContent = game.result === 'won' ? Object.keys(scores).length + (scores[levelId] ? 0 : 1) === levels.length ? 'Alle Level geschafft!' : 'Alle Knuddel befreit!' : game.result === 'lost' ? 'Noch nicht alle befreit' : 'Level aufgegeben';
      resultText(); result.show();
      if (game.result === 'won' && window.HogVictorySound) { var victorySound = HogVictorySound.play({sound:!!(window.Client && Client.pageData && Client.pageData.sound)}); if (victorySound) { setTimeout(function () { victorySound.close(); }, 1400); } }
      if (window.HogDefeat) { HogDefeat.play({ id: attemptId }, game.result === 'lost'); }
      (nextLevel.hidden ? replay : nextLevel).focus();
    }
    lastPhase = game.phase;
  }
  function frame(now) {
    if (!game) { input.lock(true); requestAnimationFrame(frame); return; }
    if (previous && !paused && game.phase !== 'finished') {
      var elapsed = Math.min((now - previous) / 1000, 0.1);
      if (release) {
        release.elapsed += elapsed;
        if (release.elapsed >= releaseSeconds) { var shot = release; release = null; if (game.launch(shot.angle, shot.power)) { shots.push([shot.angle, shot.power, game.ticks, game.world.time]); } accumulator = 0; }
      } else {
        accumulator += elapsed * (game.phase === 'flight' ? HogKatapultFlight.speed : 1);
        var steps = 0;
        while (accumulator >= HogKatapultBodies.dt && steps < HogKatapultFlight.maxSteps) { game.step(); accumulator -= HogKatapultBodies.dt; steps += 1; }
      }
    }
    previous = now; render(now); requestAnimationFrame(frame);
  }
  progress = HogKatapultProgress.create(function (id, savedScores) { scores = savedScores; start(id, true); }, function () { if (progress && levelMenu) { levelMenu.refresh(scores, progress.text()); } });
  progress.start(); requestAnimationFrame(frame);
}());
