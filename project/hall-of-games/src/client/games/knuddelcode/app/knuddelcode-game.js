// Hält die persönliche Auswahl stabil und spielt neue Versuche vor der Auswertung vollständig ab.
(function () {
  var sounds = window.HogGameSounds && HogGameSounds.create();
  var state = null, selected = [], queue = [], busy = false, awaiting = null, errorText = '', lastKey = '', resultKey = '';
  var resultScene = HogBoardResult.create({ board:document.getElementById('code-board-stage'), content:document.getElementById('secret'), actions:[document.getElementById('play-again')] });
  function el(id) { return document.getElementById(id); }
  function canEdit() { return state && state.phase !== 'finished' && (state.canSetSecret || state.canGuess); }
  function locked() { return busy || !!awaiting || !canEdit(); }
  function message() {
    if (state.phase === 'finished') { return busy ? 'Versuch wird gesetzt und ausgewertet …' : ''; }
    if (errorText) { return errorText; }
    var critical = window.HogGameNotice && HogGameNotice.critical(state); if (critical) { return critical; }
    if (busy) { return 'Versuch wird gesetzt und ausgewertet …'; }
    if (awaiting) { return 'Eingabe wird bestätigt …'; }
    if (state.canSetSecret) { return selected.length === state.codeLength ? 'Geheimcode festlegen' : 'Vier Knuddel für deinen Geheimcode wählen'; }
    if (state.canGuess) { return selected.length === state.codeLength ? 'Prüfe deinen Versuch' : 'Vier Knuddel für Versuch ' + (state.guesses.length + 1) + ' wählen'; }
    if (state.phase === 'setup') { return 'Warte auf den Geheimcode deines Gegenübers'; }
    return state.computer && state.mode === 'KI rät meinen Code' ? 'Die KI prüft deinen Geheimcode' : 'Warte auf das Ergebnis deines Gegenübers';
  }
  function controls() {
    if (!state) { return; }
    HogCodeView.render(state, selected, { locked:locked(), animating:busy, message:message(), error:errorText, pick:pick });
    // Aufgabe bleibt auch beim Beobachten und nach einem eigenen abgeschlossenen Rateweg erreichbar.
    el('resign').disabled = busy || !!awaiting || state.phase === 'finished';
  }
  function board(shown) { HogCodeBoard.render(state, selected, { shown:shown, locked:locked(), remove:remove }); }
  function focusAttempt() {
    if (state) { HogCodeBoard.focusRow(Math.max(0, Math.min(state.maxAttempts - 1, state.guesses.length - (canEdit() ? 0 : 1)))); }
  }
  function pick(colour) { if (locked() || selected.length >= state.codeLength || state.colors.indexOf(colour) < 0) { return; } errorText = ''; selected.push(colour); board(); controls(); }
  function remove(index) { if (locked()) { return; } errorText = ''; selected.splice(index, 1); board(); controls(); }
  function request(kind, work) {
    if (!state || busy || awaiting || state.phase === 'finished' || kind !== 'resign' && !canEdit()) { return false; }
    awaiting = { kind:kind, count:state.guesses.length }; errorText = ''; board(); controls();
    if (work() === false) { awaiting = null; errorText = 'Verbindung unterbrochen. Bitte erneut versuchen.'; board(); controls(); return false; } return true;
  }
  function acknowledged(next) {
    if (!awaiting) { return false; }
    return next.phase === 'finished' || awaiting.kind === 'setSecret' && !next.canSetSecret || awaiting.kind === 'guess' && next.guesses.length > awaiting.count;
  }
  function finalise() {
    if (state.phase !== 'finished' || resultKey === state.id) { return; }
    resultKey = state.id; selected = []; HogCodeView.result(state);
    if (window.HogDefeat) { HogDefeat.forWinner(state); }
    HogVictory.playForWinner(state, { container:resultScene.effects, sound:!!(window.Client && Client.pageData && Client.pageData.sound) });
    if (el('code-board-stage').scrollIntoView) { el('code-board-stage').scrollIntoView({ block:'nearest' }); }
  }
  async function drain() {
    if (busy || !queue.length) { return; }
    var next = queue.shift(), previous = state, oldCount = previous && previous.id === next.id ? previous.guesses.length : next.guesses.length;
    if (!previous || previous.id !== next.id) { awaiting = null; resultKey = ''; el('secret').hidden = true; }
    var changed = !previous || previous.id !== next.id || next.guesses.length !== previous.guesses.length || previous.canSetSecret && !next.canSetSecret;
    if (acknowledged(next)) { awaiting = null; }
    if (changed) { selected = []; errorText = ''; }
    if (sounds) { sounds.pause(); }
    state = next; busy = true; controls();
    for (var count = oldCount + 1; count <= next.guesses.length; count += 1) {
      var landed = !next.restore && window.HogSound ? HogSound.cue('piece-place') : null;
      board(count); await HogCodeBoard.animate(count - 1); if (landed) { landed(); }
    }
    busy = false; board(); controls();
    if (next.guesses.length > oldCount) { focusAttempt(); }
    finalise(); if (sounds) { sounds.update({ id: state.id, active: state.phase !== 'finished', myTurn: !!(state.canGuess || state.canSetSecret), deadline: state.turnDeadline, restored: state.restore }); } drain();
  }
  function receive(next) {
    if (!next || next.phase === 'idle') { return; }
    var copy = Object.assign({}, next); delete copy.notice; delete copy.turnDeadline;
    var key = JSON.stringify(copy) + (window.HogGameNotice && HogGameNotice.critical(next) || '');
    if (key === lastKey) { return; } lastKey = key; queue.push(next); drain();
  }
  el('clear-code').addEventListener('click', function () { if (!locked()) { selected = []; errorText = ''; board(); controls(); } });
  el('submit-code').addEventListener('click', function () {
    if (!state || selected.length !== state.codeLength) { return; } var code = selected.slice();
    request(state.canSetSecret ? 'setSecret' : 'guess', function () { return state.canSetSecret ? HogKnuddelcodeTransport.setSecret(code) : HogKnuddelcodeTransport.guess(code); });
  });
  HogResignConfirmation.attach(el('resign'), function () { return request('resign', function () { return HogKnuddelcodeTransport.resign(); }); });
  el('play-again').addEventListener('click', function () { if (state && state.phase === 'finished') { HogKnuddelcodeTransport.replay(); } });
  HogKnuddelcodeTransport.onState(receive); HogKnuddelcodeTransport.onError(function (error) { awaiting = null; if (!state || state.phase === 'finished') { return; } if (sounds) { sounds.error(); } errorText = error.message || 'Diese Eingabe ist gerade nicht möglich.'; if (!busy) { board(); } controls(); });
  function resized() { if (!busy && state && state.phase !== 'finished') { focusAttempt(); } }
  // Containerabfragen ändern die Reihen nach dem Fensterereignis; erst das fertige Brett ausrichten.
  if (window.ResizeObserver) { new ResizeObserver(resized).observe(el('guess-board')); }
  else if (window.addEventListener) { window.addEventListener('resize', resized); }
  HogKnuddelcodeTransport.connect();
}());
