// Zeigt eine Handlungsanzeige, die eigene Eingabe und das zentrale Ergebnis.
(function () {
  var paletteKey = '';
  function el(id) { return document.getElementById(id); }
  function palette(state, selection, options) {
    var root = el('palette'), key = state.colors.join(':');
    if (key !== paletteKey) {
      paletteKey = key; root.textContent = '';
      state.colors.forEach(function (colour) {
        var button = document.createElement('button'); button.type = 'button'; button.className = 'palette-figure';
        button.setAttribute('aria-label', HogCodeBoard.names[colour] + ' wählen'); button.appendChild(HogCodeBoard.figure(colour));
        button.addEventListener('click', function () { options.pick(colour); }); root.appendChild(button);
      });
    }
    Array.prototype.forEach.call(root.children, function (button) { button.disabled = options.locked || selection.length >= state.codeLength; });
  }
  function render(state, selection, options) {
    var setting = state.canSetSecret, finished = state.phase === 'finished' && !options.animating, maker = state.computer && state.mode === 'KI rät meinen Code';
    el('game-view').hidden = false; el('game-view').classList.toggle('code-game--finished', finished);
    el('status').textContent = options.message; el('status').classList.toggle('status--error', !!options.error);
    el('you-name').textContent = state.player.nick; el('you-name').title = state.player.nick;
    el('opponent-name').textContent = state.opponent.nick; el('opponent-name').title = state.opponent.nick;
    el('attempts-label').textContent = maker ? 'KI-Versuche übrig' : 'Versuche übrig'; el('attempts-left').textContent = state.remainingAttempts;
    el('opponent-attempts').textContent = state.computer ? '' : state.opponentAttempts + (state.opponentAttempts === 1 ? ' Versuch' : ' Versuche');
    el('code-controls').hidden = !(state.canSetSecret || state.canGuess) || finished;
    el('submit-code').textContent = setting ? 'Code festlegen' : 'Code prüfen'; el('submit-code').disabled = options.locked || selection.length !== state.codeLength;
    el('clear-code').disabled = options.locked || !selection.length;
    el('resign').hidden = finished; el('resign').disabled = options.locked;
    palette(state, selection, options);
    el('own-secret').hidden = !state.ownSecret || finished;
    el('own-secret-code').textContent = ''; if (state.ownSecret) { el('own-secret-code').appendChild(HogCodeBoard.slots(state.ownSecret)); }
  }
  function result(state) {
    el('secret-title').textContent = state.winner === 'you' ? 'Du gewinnst!' : state.winner === 'draw' ? 'Unentschieden' : 'Partie verloren';
    var reason = /aufgegeben|gibt auf|verlassen|zeit|abgebrochen/i.test(state.notice || '') ? state.notice : '';
    if (/^Aufgegeben/.test(reason)) { reason = 'Die Partie wurde durch Aufgabe beendet.'; }
    el('secret-message').textContent = reason || (state.computer && state.mode === 'KI rät meinen Code' ? 'Versuche der KI: ' : 'Deine Versuche: ') + state.guesses.length + ' von ' + state.maxAttempts + '.';
    el('secret-code').textContent = ''; el('secret-caption').hidden = !state.secret;
    if (state.secret) { el('secret-code').appendChild(HogCodeBoard.slots(state.secret)); }
    el('secret').hidden = false;
  }
  window.HogCodeView = { render:render, result:result };
}());
