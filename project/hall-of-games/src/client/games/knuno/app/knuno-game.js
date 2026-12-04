(function () {
  var sounds = window.HogKnunoSounds && HogKnunoSounds.create();
  var state, pendingCard, waiting = false, resignPending = false, animationBusy = false, queue = [], errorText = '';
  var game = document.getElementById('game'), resultScene = HogBoardResult.create({ board: document.querySelector('.play-table'), actions: [document.getElementById('replay')] });
  function byId(id) { return document.getElementById(id); }
  function label(card) { return card.value === 'wild4' ? '+4' : card.value === 'draw2' ? '+2' : card.value === 'skip' ? 'Aussetzen' : card.value === 'reverse' ? 'Richtung wechseln' : card.value === 'wild' ? 'Farbwahl' : String(card.value); }
  function glyph(card) { return card.value === 'skip' ? '⊘' : card.value === 'reverse' ? '↻' : card.value === 'wild' ? '✦' : label(card); }
  function className(card) { return 'card ' + (card.colour === 'wild' ? 'wild' : card.colour) + ' value-' + card.value; }
  function yours() { return state && state.phase === 'active' && state.turn === 'you' && (!state.turnDeadline || state.turnDeadline > Date.now()); }
  function seconds() { return state && state.phase === 'active' && state.turnDeadline ? Math.max(0, Math.ceil((state.turnDeadline - Date.now()) / 1000)) + ' s' : ''; }
  function face(element, entry) {
    var number = document.createElement('span'), art = document.createElement('span');
    element.className = className(entry); element.textContent = ''; element.setAttribute('aria-label', HogKnunoInformation.colourName(entry.colour) + ' · ' + label(entry));
    number.className = 'card-number'; number.textContent = glyph(entry); art.className = 'card-art'; art.setAttribute('aria-hidden', 'true'); element.appendChild(number); element.appendChild(art);
  }
  function send(type, first, second) {
    waiting = true; refreshInputs();
    if (HogKnunoTransport[type](first, second) === false) { waiting = false; refreshInputs(); }
  }
  function chooseCard(entry) {
    if (!yours() || waiting || animationBusy || pendingCard || state.legal.cards.indexOf(entry.id) < 0) { return; }
    if (entry.colour !== 'wild') { send('play', entry.id, null); return; }
    pendingCard = entry; byId('colours').hidden = false; refreshInputs(); byId('colours').querySelector('[data-colour]').focus();
  }
  function card(entry) { var button = document.createElement('button'); button.type = 'button'; face(button, entry); button.dataset.cardId = entry.id; button.onclick = function () { chooseCard(entry); }; return button; }
  function animate(element, name) { element.classList.remove('computer-played', 'player-played', name); void element.offsetWidth; element.classList.add(name); }
  function setCallBadge(id, called, fresh) { var badge = byId(id); badge.hidden = !called; if (called && fresh) { animate(badge, 'called-now'); } }
  function catchAvailable() { return yours() && state.opponent.count === 1 && !state.opponent.called && !(state.opponent.protectedUntil && Date.now() < state.opponent.protectedUntil); }
  function refreshInputs() {
    var active = state && state.phase === 'active', blocked = waiting || animationBusy || !!pendingCard, message;
    if (!state) { return; }
    Array.prototype.forEach.call(byId('hand').children, function (button) { var enabled = yours() && !blocked && state.legal.cards.indexOf(button.dataset.cardId) >= 0; button.disabled = !enabled; button.classList.toggle('playable', enabled); });
    byId('deck').disabled = !yours() || blocked || !state.legal.draw;
    byId('call').hidden = !active || !state.legal.call; byId('call').disabled = !active || blocked || !state.legal.call; byId('call').classList.toggle('pulse', active && !!state.legal.call);
    byId('catch').disabled = blocked || !catchAvailable(); byId('catch').hidden = byId('catch').disabled;
    byId('resign').hidden = !active; byId('resign').disabled = !active || blocked || resignPending;
    byId('replay').hidden = active; byId('replay').disabled = animationBusy;
    byId('timer').hidden = !seconds(); byId('timer').textContent = seconds();
    message = HogKnunoInformation.message(state, { error: errorText, colour: !!pendingCard, busy: animationBusy, waiting: waiting, catchAvailable: catchAvailable() });
    byId('hint').textContent = message; byId('hint').hidden = !message;
  }
  function showResult() {
    var finished = state.phase === 'finished' && !animationBusy;
    game.classList.toggle('is-finished', finished);
    if (sounds) { sounds.update(state, animationBusy); }
    if (!finished) { resultScene.hide(); return; }
    if (window.HogDefeat) { HogDefeat.forWinner(state); }
    resultScene.show({ title: state.notice || (state.winner === 'you' ? 'Du gewinnst!' : state.winner === 'draw' ? 'Unentschieden' : state.opponent.nick + ' gewinnt.') });
    if (window.HogVictory) { HogVictory.playForWinner(state, { container: resultScene.effects, sound: !!(window.Client && Client.pageData && Client.pageData.sound) }); }
  }
  function render(next) {
    var previous = state, hand = byId('hand'), changed = previous && previous.top.id !== next.top.id, playerCalled = next.player.count === 1 && next.player.called, opponentCalled = next.opponent.count === 1 && next.opponent.called;
    state = next; waiting = false; resignPending = false; errorText = ''; game.hidden = false;
    if (pendingCard && (!yours() || next.legal.cards.indexOf(pendingCard.id) < 0)) { pendingCard = null; byId('colours').hidden = true; }
    if (next.phase !== 'active') { pendingCard = null; byId('colours').hidden = true; resignConfirmation.reset(); }
    byId('you').textContent = next.player.nick; byId('opponent').textContent = next.opponent.nick; byId('you-count').textContent = next.player.count; byId('opponent-count').textContent = next.opponent.count;
    byId('you-cards').textContent = next.player.count === 1 ? 'Karte' : 'Karten'; byId('opponent-cards').textContent = next.opponent.count === 1 ? 'Karte' : 'Karten';
    setCallBadge('you-call', playerCalled, playerCalled && (!previous || !previous.player.called)); setCallBadge('opponent-call', opponentCalled, opponentCalled && (!previous || !previous.opponent.called));
    face(byId('top'), next.top); byId('current-colour').textContent = 'Farbe: ' + HogKnunoInformation.colourName(next.colour || next.top.colour);
    if (changed) { animate(byId('top'), previous.turn === 'opponent' ? 'computer-played' : 'player-played'); }
    if (previous && previous.opponent.count < next.opponent.count) { animate(byId('opponent-count').parentNode.parentNode, 'computer-drew'); }
    hand.textContent = ''; next.player.cards.slice().sort(function (a, b) { return a.colour.localeCompare(b.colour) || String(a.value).localeCompare(String(b.value)); }).forEach(function (entry) { hand.appendChild(card(entry)); });
    refreshInputs(); showResult();
  }
  function present(next) {
    if (animationBusy) { queue.push(next); return; }
    var audio = sounds && sounds.transition(state, next);
    animationBusy = !!(state && state.id === next.id && state.top.id !== next.top.id); render(next);
    if (audio && audio.draw) { audio.draw(); }
    if (animationBusy) { window.setTimeout(function () { animationBusy = false; if (audio && audio.place) { audio.place(); } refreshInputs(); showResult(); if (queue.length) { present(queue.shift()); } }, 560); }
  }
  function cancelColour() { pendingCard = null; byId('colours').hidden = true; refreshInputs(); var first = byId('hand').querySelector('.playable'); if (first) { first.focus(); } }
  byId('colour-cancel').onclick = cancelColour;
  Array.prototype.forEach.call(document.querySelectorAll('[data-colour]'), function (button) { button.onclick = function () { if (!pendingCard || waiting || animationBusy) { return; } var id = pendingCard.id; pendingCard = null; byId('colours').hidden = true; send('play', id, button.dataset.colour); }; });
  byId('colours').onkeydown = function (event) { var buttons = this.querySelectorAll('button'), first = buttons[0], last = buttons[buttons.length - 1]; if (event.key === 'Escape') { cancelColour(); } if (event.key === 'Tab' && event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); } else if (event.key === 'Tab' && !event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); } };
  byId('deck').onclick = function () { if (!byId('deck').disabled) { send('draw'); } }; byId('call').onclick = function () { if (!byId('call').disabled) { send('call'); } }; byId('catch').onclick = function () { if (!byId('catch').disabled) { send('catchMiss'); } };
  var resignConfirmation = HogResignConfirmation.attach(byId('resign'), function () { if (!state || state.phase !== 'active' || resignPending) { return; } resignPending = true; errorText = 'Partie wird aufgegeben …'; send('resign'); });
  byId('replay').onclick = function () { HogKnunoTransport.replay(); };
  HogKnunoTransport.onState(present); HogKnunoTransport.onError(function (error) { if (sounds) { sounds.error(state); } waiting = false; resignPending = false; errorText = error.message; refreshInputs(); });
  byId('version').textContent = window.Client && Client.pageData ? 'v' + Client.pageData.version : ''; HogKnunoTransport.connect();
  setInterval(function () { HogKnunoTransport.ping(); refreshInputs(); }, 1000);
}());
