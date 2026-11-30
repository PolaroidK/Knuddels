// Rendert Rundenübersicht, Pokerhand, Ergebnislayout und ruhende Spielwürfel.
(function () {
  var state = null, held = [], rolling = false, actionPending = false, errorText = '', pendingStates = [], currentActions = null;
  var companions = ['../../assets/figures/full/knuddel-yellow.png', '../../assets/figures/full/knuddel-blue.png', '../../assets/figures/full/knuddel-green.png', '../../assets/figures/full/knuddel-red.png'];
  function el(id) { return document.getElementById(id); }
  function asset(path) { return window.HogAssetUrl ? window.HogAssetUrl(path) : path; }
  function information() {
    var warning;
    if (!state || state.phase === 'finished') { return ''; }
    if (errorText) { return errorText; }
    warning = window.HogGameNotice && HogGameNotice.critical(state); if (warning) { return warning; }
    if (state.phase !== 'active') { return ''; }
    if (actionPending) { return 'Aktion wird bestätigt …'; }
    if (rolling) { return state.turnNick + ' würfelt'; }
    if (state.turn !== 'you') { return state.turnNick + ' ist am Zug'; }
    return state.rolls >= 3 ? 'Hand sichern' : state.rolls ? 'Würfel behalten, neu würfeln oder Hand sichern' : 'Erster Wurf';
  }
  function refreshControls() {
    var active = state && state.phase === 'active', blocked = rolling || actionPending;
    if (!state) { return; }
    el('hint').textContent = information(); el('hint').hidden = !el('hint').textContent;
    document.querySelector('.hand-zone').classList.toggle('is-revealing', rolling);
    el('roll').hidden = !active || state.rolls >= 3; el('roll').disabled = blocked || !active || state.turn !== 'you' || state.rolls >= 3;
    el('bank').hidden = !active; el('bank').disabled = blocked || !active || state.turn !== 'you' || !state.canBank;
    el('next-round').hidden = state.phase !== 'round-result'; el('next-round').disabled = blocked || state.phase !== 'round-result' || state.turn !== 'you';
    el('resign').hidden = state.phase === 'finished'; el('resign').disabled = blocked || state.phase === 'finished';
    el('replay').hidden = state.phase !== 'finished'; el('replay').disabled = blocked;
    Array.prototype.forEach.call(document.querySelectorAll('.die'), function (button) { button.disabled = blocked || !active || state.turn !== 'you' || !state.rolls; });
  }
  function emptySlots(root, amount) { var index; for (index = 0; index < amount; index += 1) { var slot = document.createElement('span'); slot.className = 'die-slot'; slot.setAttribute('aria-hidden', 'true'); root.appendChild(slot); } }
  function diceButton(value, index, actions, featured) {
    var button = document.createElement('button'), isHeld = held.indexOf(index) !== -1;
    button.type = 'button'; button.className = 'die' + (isHeld ? ' held' : '') + (rolling && !isHeld ? ' rolling' : '') + (featured(index, value) ? ' featured' : '');
    button.setAttribute('data-dice-index', index); button.setAttribute('data-dice-value', value);
    button.setAttribute('aria-pressed', isHeld ? 'true' : 'false');
    button.setAttribute('aria-label', value + (value === 1 ? ' Auge' : ' Augen') + (isHeld ? ', behalten' : ', zum Behalten auswählen'));
    button.disabled = !(state && state.phase === 'active' && state.turn === 'you' && state.rolls > 0 && !rolling && !actionPending);
    button.addEventListener('click', function () { actions.toggle(index); }); return button;
  }
  function relevantFaces(hand) {
    if (!hand) { return []; }
    if (hand.id === 'straight') { return [1, 2, 3, 4, 5, 6]; }
    return (hand.tie || []).slice(0, hand.id === 'two-pair' || hand.id === 'full' ? 2 : 1);
  }
  function drawDice(actions) {
    var dice = el('dice'), kept = el('held-dice'), values = state && state.currentDice || [], faces = relevantFaces(state && state.currentHand), selected = held.slice();
    dice.textContent = ''; kept.textContent = '';
    values.forEach(function (face, i) { var root = selected.indexOf(i) >= 0 ? kept : dice; root.appendChild(diceButton(face, i, actions, function (at, shown) { return faces.indexOf(shown) >= 0; })); });
    emptySlots(dice, 5 - values.filter(function (_, at) { return selected.indexOf(at) < 0; }).length);
    emptySlots(kept, 5 - selected.filter(function (at) { return at >= 0 && at < values.length; }).length);
    el('hand-label').hidden = !(state && state.currentHand);
    el('held-count').textContent = selected.length + ' / 5';
    el('roll-dice-count').textContent = ((values.length || 5) - selected.length) + ' Würfel';
    if (values.length && window.HogDiceRoll && window.HogDiceRoll.show && !rolling) {
      window.HogDiceRoll.show(values);
      [dice, kept].forEach(function (root) {
        var buttons = root.querySelectorAll('.die'), models = root.querySelectorAll('.hog-dice3d'), i;
        for (i = 0; i < Math.min(buttons.length, models.length); i += 1) { models[i].classList.toggle('featured', faces.indexOf(Number(buttons[i].getAttribute('data-dice-value'))) >= 0); }
      });
    }
  }
  function finishRoll() {
    rolling = false;
    if (pendingStates.length) { return pendingStates.shift(); }
    if (state) { drawDice(currentActions); refreshControls(); if (window.HogDefeat) { HogDefeat.forLeader(state); } }
    return null;
  }
  function render(next, actions, animate) {
    var active, players, turnIndex, currentHand;
    if (rolling) { pendingStates.push({ state: next, actions: actions }); return false; }
    state = next; currentActions = actions; held = actions.selected(); rolling = !!animate; errorText = ''; active = next.phase === 'active'; players = next.players || []; turnIndex = players.map(function (entry) { return entry.id; }).indexOf(next.turnId); currentHand = next.currentHand;
    el('game').hidden = false;
    el('game').classList.toggle('is-finished', next.phase === 'finished');
    window.HogKnuddelpokerScoreboard.render(next); window.HogKnuddelpokerResult.render(next);
    el('roll-count').textContent = active ? 'Wurf ' + next.rolls + ' / 3' : '';
    el('hand-label').textContent = currentHand ? currentHand.label : ''; el('hand-points').textContent = currentHand ? '+' + currentHand.points + ' P' : '';
    document.querySelector('.hand-zone').hidden = !currentHand;
    el('hand-caption').textContent = '';
    el('companion').src = asset(companions[Math.max(0, Math.min(turnIndex, companions.length - 1))]);
    el('roll').textContent = next.rolls ? 'Neu würfeln' : 'Würfeln'; el('roll').classList.toggle('primary', !next.rolls || next.rolls < 3); el('bank').classList.toggle('primary', !!next.rolls && next.rolls >= 3);
    drawDice(actions); refreshControls();
    if (!rolling && window.HogDefeat) { HogDefeat.forLeader(next); }
    if (window.HogVictory && next.phase === 'finished' && !next.personalExit) { window.HogVictory.playForLeader(next, { container: el('event-result'), sound: !!(window.Client && window.Client.pageData && window.Client.pageData.sound) }); }
    return !!animate;
  }
  function updateHeld(nextHeld) { held = nextHeld.slice(); if (state && !rolling) { drawDice(currentActions); var table = el('table-zones'); table.classList.remove('selection-change'); void table.offsetWidth; table.classList.add('selection-change'); } }
  window.HogKnuddelpokerRenderer = { create: function () { return {
    render: render, updateHeld: updateHeld, isRolling: function () { return rolling; }, finishRoll: finishRoll,
    queue: function (next, actions) { pendingStates.push({ state: next, actions: actions }); },
    setPending: function (value) { actionPending = value; refreshControls(); },
    showError: function (message) { errorText = message; refreshControls(); }
  }; } };
}());
