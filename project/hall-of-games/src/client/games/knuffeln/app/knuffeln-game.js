(function () {
  var sounds = window.HogGameSounds && HogGameSounds.create();
  var state = null, held = [], rolling = false, pending = false, queue = [], errorText = '', scorecardsReady = false;
  var SCORECARD_ASSET = '../../assets/scorecards/knuffeln-scorecard-printed-v1.png';
  function el(id) { return document.getElementById(id); }
  function revealScorecards() { scorecardsReady = true; if (state) { el('scorecards').hidden = false; } }
  function preloadScorecard() {
    var image = new Image(); image.onload = revealScorecards; image.onerror = revealScorecards;
    image.src = window.HogAssetUrl ? HogAssetUrl(SCORECARD_ASSET) : SCORECARD_ASSET;
    if (image.complete) { revealScorecards(); }
  }
  function playable() { return state && state.phase === 'active' && state.turn === 'you'; }
  function canChoose() { return playable() && !rolling && !pending && state.rolls > 0; }
  function instruction() {
    var warning;
    if (!state || state.phase === 'finished') { return ''; }
    if (errorText) { return errorText; }
    warning = window.HogGameNotice && HogGameNotice.critical(state); if (warning) { return warning; }
    if (rolling) { return state.turnNick + ' würfelt'; }
    if (pending) { return 'Aktion wird bestätigt …'; }
    if (!playable()) { return state.turnNick + ' ist am Zug'; }
    return state.rolls === 3 ? 'Wertung eintragen' : state.rolls ? 'Weiterwürfeln oder eintragen' : 'Würfeln';
  }
  function winning(next) {
    if (next.phase !== 'finished' || !next.player) { return false; }
    var ranking = (next.ranking || []).filter(function (entry) { return !entry.resigned && typeof entry.total === 'number' && isFinite(entry.total); }), own = ranking.filter(function (entry) { return entry.id === next.player.id; })[0];
    return !!(own && ranking.length > 1 && ranking.every(function (entry) { return entry === own || entry.total < own.total; }));
  }
  function refreshInputs() {
    if (sounds && state && !rolling) { sounds.update({ id:state.id, active:state.phase === 'active', myTurn:state.turn === 'you', deadline:state.turnDeadline, outcome: winning(state) ? 'won' : '', restored:state.restore }); }
    el('roll').disabled = rolling || pending || !playable() || state.rolls >= 3;
    el('resign').disabled = rolling || pending || state.phase !== 'active';
    el('status').textContent = instruction(); el('status').hidden = !el('status').textContent;
    Array.prototype.forEach.call(document.querySelectorAll('button.die'), function (button) { button.disabled = !canChoose(); });
    if (!canChoose()) { Array.prototype.forEach.call(document.querySelectorAll('button.score-row'), function (button) { button.disabled = true; }); }
  }
  function request(type, value) {
    pending = true; errorText = ''; refreshInputs();
    if (HogKnuffelnTransport[type](value) === false) { pending = false; drawScorecards(); refreshInputs(); }
  }
  function score(category) { if (canChoose()) { request('score', category); } }
  function drawScorecards() { HogKnuffelnScorecards.render(el('scorecards'), state, score, { canScore: canChoose() }); }
  function die(value, index) {
    var button = document.createElement('button'), isHeld = held.indexOf(index) !== -1;
    button.type = 'button'; button.className = 'die' + (rolling && !isHeld ? ' rolling' : '') + (isHeld ? ' held' : '');
    button.setAttribute('data-dice-index', index); button.setAttribute('aria-pressed', String(isHeld));
    button.disabled = !canChoose(); button.setAttribute('aria-label', value + (value === 1 ? ' Auge' : ' Augen') + (isHeld ? ', behalten' : ''));
    button.addEventListener('click', function () {
      var at;
      if (!canChoose()) { return; }
      at = held.indexOf(index); if (at === -1) { held.push(index); } else { held.splice(at, 1); }
      renderDice();
    });
    return button;
  }
  function renderDice(values) {
    var root = el('dice'), kept = el('held-dice');
    root.textContent = ''; kept.textContent = ''; values = values || state && state.dice || [];
    root.classList.toggle('empty', !values.length); kept.classList.toggle('empty', !held.length);
    values.forEach(function (value, index) { if (held.indexOf(index) === -1) { root.appendChild(die(value, index)); } });
    held.map(function (index) { return { index: index, value: values[index] }; }).sort(function (a, b) { return a.value - b.value || a.index - b.index; }).forEach(function (entry) { kept.appendChild(die(entry.value, entry.index)); });
    if (!rolling && values.length && window.HogDiceRoll && HogDiceRoll.show) { HogDiceRoll.show(values); }
  }
  function finishText(ranking) {
    var active = (ranking || []).filter(function (entry) { return !entry.resigned; }), best, winners;
    if (!active.length) { return 'Partie beendet'; }
    best = active[0].total; winners = active.filter(function (entry) { return entry.total === best; });
    return winners.length > 1 ? 'Unentschieden zwischen ' + winners.map(function (entry) { return entry.nick; }).join(' und ') + ' mit ' + best + ' Punkten' : 'Gewonnen hat ' + winners[0].nick + ' mit ' + best + ' Punkten';
  }
  function finishRoll() {
    rolling = false; renderDice(); drawScorecards(); refreshInputs();
    if (queue.length) { present(queue.shift()); }
  }
  function animatedFaces(faces) { return faces.map(function (value, index) { return held.indexOf(index) !== -1 ? state.dice[index] : value; }); }
  function render(next) {
    var previous = state, animate = !!previous && next.phase === 'active' && next.rolls > 0 && next.dice.length && (next.turnId !== previous.turnId || next.rolls > previous.rolls) && window.HogDiceRoll;
    if (window.HogPlayerDiceColours) { HogPlayerDiceColours.activate(next.turnColour); }
    state = next; held = (next.held || []).slice(); rolling = !!animate; if (rolling && sounds) { sounds.pause(); } pending = false; errorText = ''; el('game').hidden = false;
    el('game').classList.toggle('knuffeln-many-players', (next.players || []).length >= 3);
    el('game').classList.toggle('knuffeln-four-players', (next.players || []).length === 4);
    el('game').classList.toggle('knuffeln-finished', next.phase === 'finished');
    el('scorecards').hidden = !scorecardsReady;
    el('roll').textContent = next.rolls === 3 ? 'Wertung eintragen' : next.rolls ? 'Neu würfeln · ' + (3 - next.rolls) : 'Würfeln';
    el('roll').parentNode.hidden = next.phase !== 'active'; el('resign').hidden = next.phase !== 'active';
    el('finish').hidden = next.phase !== 'finished'; el('finish-title').textContent = finishText(next.ranking);
    drawScorecards(); refreshInputs();
    if (window.HogDefeat) { HogDefeat.forLeader(next); }
    if (animate) {
      HogDiceRoll.play(next.dice, function (faces) { renderDice(animatedFaces(faces)); }, function () {}, { surface: el('dice'), onSettled: finishRoll });
    } else { renderDice(); }
  }
  function present(next) { if (rolling) { queue.push(next); return; } render(next); }
  el('roll').addEventListener('click', function () { if (playable() && !rolling && !pending && state.rolls < 3) { request('roll', held.slice()); } });
  var resignConfirmation = HogResignConfirmation.attach(el('resign'), function () { if (state && state.phase === 'active' && !rolling && !pending) { request('resign'); } });
  el('replay').addEventListener('click', function () { HogKnuffelnTransport.replay(); });
  preloadScorecard(); HogKnuffelnTransport.onState(present);
  HogKnuffelnTransport.onError(function (error) { if (sounds && state && state.phase === 'active') { sounds.error(); } pending = false; errorText = error.message || 'Das war gerade nicht möglich.'; resignConfirmation.reset(); drawScorecards(); refreshInputs(); });
  el('version').textContent = window.Client && Client.pageData ? 'v' + Client.pageData.version : ''; HogKnuffelnTransport.connect();
}());
