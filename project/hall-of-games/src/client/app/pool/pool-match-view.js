// Projiziert den aktuellen Pool-Spielstand auf Kopf, Entscheidungen und Brettabschluss.
(function () {
  function element(id) { return document.getElementById(id); }
  function install() {
    var controls = document.querySelector('.game-controls'), copy = document.createElement('div');
    copy.className = 'pool-action-copy'; controls.appendChild(copy);
    ['shot-help', 'match-status', 'pool-pocket-host'].forEach(function (id) { copy.appendChild(element(id)); });
  }
  function render(state, scene) {
    var finished = state.phase === 'finished';
    element('game-view').dataset.phase = state.phase; element('game-view').hidden = false;
    element('play-again').hidden = !finished;
    if (window.HogGameHud) { HogGameHud.update(state); }
    element('break-choice').hidden = !state.breakChoice;
    if (state.breakChoice) {
      element('break-choice-text').textContent = state.breakChoice.type === 'eight-on-break' ? 'Acht beim Anstoß:' : 'Ungültiger Anstoß:';
      Array.prototype.forEach.call(element('break-choice').querySelectorAll('[data-break-action]'), function (button) { button.hidden = state.breakChoice.actions.indexOf(button.getAttribute('data-break-action')) === -1; });
    }
    element('you-name').textContent = state.player.nick;
    if (state.variant !== 'speedball') { element('opponent-name').textContent = state.opponent ? state.opponent.nick : 'Warte auf Gegner'; }
    element('your-group').textContent = state.variant === 'snooker' ? 'Ziel: ' + state.targetLabel : HogPoolGroupLabels.name(state.yourGroup);
    element('remaining').textContent = state.variant === 'snooker' ? state.remaining.snooker + ' Rote' : state.variant === 'speedball' ? state.yourGroup ? state.remaining[state.yourGroup] + ' + Acht' : 'Gruppe wählen' : state.yourGroup ? state.remaining[state.yourGroup] : state.remaining.voll + state.remaining.halb + 1;
    if (state.scores) {
      if (element('your-score')) { element('your-score').textContent = state.scores.you; }
      if (element('opponent-score')) { element('opponent-score').textContent = state.scores.opponent; }
    }
    if (finished) { scene.show({ title: state.notice || (state.winner === 'you' ? 'Du gewinnst!' : state.winner === 'draw' ? 'Unentschieden' : 'Partie beendet') }); }
    else { scene.hide(); }
    element('match-status').textContent = finished ? '' : state.notice && !/ist am Zug|Du bist am Zug|Warte auf deinen Gegner|^Partie verbunden\.$|^Weiter im Takt – du bleibst am Tisch\.$/.test(state.notice) ? state.notice : '';
    if (finished && window.HogVictory) { HogVictory.playForWinner(state, { container: scene.effects, sound: !!(window.Client && Client.pageData && Client.pageData.sound) }); }
  }
  window.HogPoolMatchView = { render: render };
  install();
}());
