// Aktualisiert das kompakte Tisch-HUD unabhängig vom Ablauf der Partie.
(function () {
  var state = null, frame = null, timer = null, clockStartedAt = 0, clockRemaining = 0;
  function byId(id) { return document.getElementById(id); }
  function clockText(milliseconds) { var seconds = Math.max(0, Math.ceil((Number(milliseconds) || 0) / 1000)); return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0'); }
  function source(id) { return window.HogPoolBallRenderer.source(id); }
  function image(id, className) { var ball = document.createElement('img'); ball.className = 'hud-ball ' + className; ball.src = source(id); ball.alt = id === 'cue' ? 'Weiße Kugel' : 'Kugel ' + id; ball.draggable = false; return ball; }
  function balls(id, group, list, eightReady, variant) {
    var root = byId(id), index, item, number;
    if (!root) { return; }
    root.textContent = '';
    if (list && list.length) { for (index = 0; index < list.length; index += 1) { item = list[index]; root.appendChild(image(item.id, !item.onTable ? 'pocketed' : '')); } }
    else if (variant !== 'nine-ball' && variant !== 'snooker' && variant !== 'speedball') { for (index = 0; index < 7; index += 1) { number = group === 'halb' ? index + 9 : index + 1; root.appendChild(image(number, group === 'open' ? 'open' : '')); } }
    if (variant !== 'nine-ball' && variant !== 'snooker' && variant !== 'speedball') { root.appendChild(image(8, 'eight' + (eightReady ? ' ready' : ''))); }
  }
  function resetClock(next) { var fallback = next.speedballRemaining === undefined ? next.turnDeadline ? Math.max(0, next.turnDeadline - Date.now()) : 0 : next.speedballRemaining; clockStartedAt = Date.now(); clockRemaining = next.speedballRemaining === undefined ? next.turnRemaining === undefined ? fallback : Math.max(0, Number(next.turnRemaining) || 0) : Math.max(0, Number(next.speedballRemaining) || 0); }
  function information(next) {
    var target = byId('pool-target'), turn = byId('pool-turn'), group = next.turn === 'opponent' ? next.opponentGroup : next.yourGroup;
    if (!target || !turn) { return; }
    target.hidden = turn.hidden = next.phase !== 'active';
    target.textContent = next.variant === 'nine-ball' ? 'Zielkugel: ' + next.lowestBall + ' · Neun zum Sieg' : next.variant === 'snooker' ? 'Ziel: ' + next.targetLabel : group ? HogPoolGroupLabels.name(group) : 'Tisch offen';
    turn.textContent = next.variant === 'speedball' ? 'Zeitjagd' : next.turn === 'you' ? 'Dein Zug' : (next.opponent ? next.opponent.nick : 'Gegner') + ' ist am Zug';
    document.body.classList.toggle('pool-solo', next.variant === 'speedball');
    if (next.variant === 'speedball' && next.phase !== 'active') { byId('opponent-name').textContent = clockText(next.speedballRemaining); }
  }
  function drawClock() {
    var fill = byId('turn-clock-fill'), clock = byId('turn-clock'), left, percent;
    if (!state || !clockRemaining || state.phase !== 'active') { if (clock) { clock.hidden = true; } if (byId('pool-time')) { byId('pool-time').textContent = ''; } frame = null; return; }
    left = Math.max(0, clockRemaining - (Date.now() - clockStartedAt)); percent = left / (state.speedballLimit || 20000) * 100;
    if (clock) { clock.hidden = false; clock.classList.toggle('urgent', left <= 5000); }
    if (fill) { fill.style.width = percent + '%'; }
    if (byId('pool-time')) { byId('pool-time').textContent = state.variant === 'speedball' ? '' : Math.ceil(left / 1000) + ' s'; }
    if (state.variant === 'speedball') { byId('opponent-name').textContent = clockText(left); }
    frame = requestAnimationFrame(drawClock);
  }
  function showToast() {
    var toast = byId('match-status'), priority, message, finished = state && state.phase !== 'active';
    if (!toast) { return; }
    message = toast.textContent.trim(); priority = !!message || !!(byId('game-view') && byId('game-view').dataset.feedback);
    if (byId('pool-turn')) { byId('pool-turn').hidden = !!finished || priority; }
    if (byId('shot-help')) { byId('shot-help').hidden = !!finished || priority; }
    toast.classList.remove('visible'); void toast.offsetWidth; toast.classList.add('visible');
    if (timer) { clearTimeout(timer); } timer = setTimeout(function () {
      toast.classList.remove('visible');
      // Die Gruppenzuweisung ist danach bereits dauerhaft in den Kugelanzeigen erkennbar.
      if (state && state.phase === 'active' && toast.textContent.trim() === message && /^.+: (?:Volle|Halbe) · .+: (?:Volle|Halbe)\.$/.test(message)) {
        toast.textContent = ''; byId('pool-turn').hidden = false; byId('shot-help').hidden = false;
      }
    }, 2500);
  }
  function update(next) {
    var yourRemaining = next.yourGroup ? next.remaining[next.yourGroup] : 7, opponentRemaining = next.opponentGroup ? next.remaining[next.opponentGroup] : 7, newTurn = !state || next.revision !== state.revision || next.turnDeadline !== state.turnDeadline;
    state = next; information(next); if (newTurn) { resetClock(next); }
    if (next.variant === 'nine-ball') { yourRemaining = next.remaining.nine; opponentRemaining = next.remaining.nine; }
    if (next.variant === 'snooker') { yourRemaining = next.remaining.snooker; opponentRemaining = next.remaining.snooker; }
    if (next.variant === 'speedball') { yourRemaining = next.yourGroup ? next.remaining[next.yourGroup] : 15; opponentRemaining = 0; }
    balls('your-balls', next.yourGroup, next.yourBalls, !!next.yourGroup && yourRemaining === 0, next.variant); balls('opponent-balls', next.opponentGroup, next.opponentBalls, !!next.opponentGroup && opponentRemaining === 0, next.variant);
    byId('your-hud').classList.toggle('is-active', next.turn === 'you' && next.phase === 'active'); byId('opponent-hud').classList.toggle('is-active', next.turn === 'opponent' && next.phase === 'active');
    if (frame === null) { drawClock(); } if (next.notice) { showToast(); }
  }
  if (window.MutationObserver && byId('match-status')) { new MutationObserver(showToast).observe(byId('match-status'), { childList: true, characterData: true, subtree: true }); }
  window.HogGameHud = { update: update, showToast: showToast };
}());
