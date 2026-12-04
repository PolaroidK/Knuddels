// Rendert Knuddelzehns Tisch, Wertung, Auswahl und Ereignisse aus dem Snapshot.
(function () {
  var state = null, selected = [], disabled = true, flags = {};
  function el(id) { return document.getElementById(id); }
  function createDie(value, index, secured, scoring, rolling) {
    var button = document.createElement('button'), selectedDie = !secured && selected.indexOf(index) !== -1;
    button.type = 'button'; button.className = 'die' + (secured ? ' secured' : '') + (selectedDie ? ' selected' : '') + (scoring ? ' scoring' : ' non-scoring') + (rolling ? ' rolling' : '');
    button.setAttribute('data-dice-index', index); button.setAttribute('data-dice-value', value); button.setAttribute('aria-label', value + (value === 1 ? ' Auge' : ' Augen') + (secured ? ', gesichert' : scoring ? ', wertend' : ', nicht wertend') + (selectedDie ? ', ausgewählt' : ''));
    button.disabled = secured || disabled || rolling; button.setAttribute('aria-pressed', selectedDie ? 'true' : 'false');
    return button;
  }
  function slots(root, values, secured, rolling) {
    var scoring = secured || !(state.currentDice || []).length ? [] : HogKnuddelzehnInteractions.scoringIndexes(values), position, button;
    root.textContent = ''; root.classList.toggle('occupied', !!values.length); root.setAttribute('data-count', String(values.length));
    for (position = 0; position < values.length; position += 1) {
      button = createDie(values[position], position, secured, secured || scoring.indexOf(position) !== -1, rolling); root.appendChild(button);
    }
  }
  function renderDice(rolling) {
    var current = state.currentDice || [], kept = state.securedDice || [];
    slots(el('dice'), current, false, rolling); slots(el('secured-dice'), kept, true, false);
    el('dice').classList.toggle('ready-dice', !current.length);
    el('secured-label').textContent = kept.length ? String(kept.length) : '';
  }
  function player(entry) {
    var row = document.createElement('article'), marker = document.createElement('span'), details = document.createElement('span'), name = document.createElement('strong'), score = document.createElement('b'), progress = document.createElement('span');
    row.className = 'player' + (entry.id === state.player.id ? ' you' : '') + (state.phase === 'active' && entry.id === state.turnId ? ' turn' : '') + (entry.resigned ? ' resigned' : '');
    marker.className = 'player-marker'; marker.setAttribute('aria-hidden', 'true'); name.textContent = entry.nick + (entry.computer && !/\(KI\)/.test(entry.nick) ? ' · KI' : ''); details.className = 'player-details'; details.textContent = entry.resigned ? 'Aufgegeben' : ''; score.textContent = entry.total.toLocaleString('de-DE'); score.setAttribute('aria-label', entry.total + ' Punkte'); row.setAttribute('aria-label', name.textContent + (state.phase === 'active' && entry.id === state.turnId ? ', am Zug' : '')); progress.className = 'player-progress'; progress.style.setProperty('--score-progress', Math.min(100, entry.total / state.target * 100) + '%');
    row.appendChild(marker); row.appendChild(name); row.appendChild(details); row.appendChild(score); row.appendChild(progress); return row;
  }
  function renderPlayers() { var root = el('players'); root.textContent = ''; (state.players || []).forEach(function (entry) { root.appendChild(player(entry)); }); }
  function ownTurn() { return state.phase === 'active' && state.turn === 'you'; }
  function refreshControls() {
    var final = state.phase === 'finished', chosen = HogKnuddelzehnInteractions.points(state.currentDice.filter(function (_, index) { return selected.indexOf(index) !== -1; }));
    disabled = flags.locked || flags.rolling || !ownTurn() || !state.currentDice.length;
    Array.prototype.forEach.call(el('dice').querySelectorAll('.die'), function (die) { die.disabled = disabled; });
    el('roll').disabled = final || flags.locked || flags.rolling || !state.canRoll;
    el('risk').disabled = disabled || !chosen; el('bank').disabled = el('risk').disabled;
    el('resign').disabled = final || flags.locked || flags.rolling;
    HogKnuddelzehnInformation.update(state, selected, flags);
  }
  function present(next, options) {
    var previous = state, animate = options && options.animate, isFinal = next.phase === 'finished';
    state = next; selected = options && options.selection || [];
    flags = { rolling: !!animate, locked: !!(options && options.locked), error: options && options.error || '' };
    disabled = flags.locked || flags.rolling || !ownTurn() || !next.currentDice.length;
    if (window.HogPlayerDiceColours) { HogPlayerDiceColours.activate(next.turnColour); }
    el('game').hidden = false;
    el('game').classList.toggle('is-finished', isFinal);
    renderPlayers(); renderDice(!!animate);
    el('roll').hidden = !next.canRoll;
    el('risk').hidden = !next.currentDice.length || next.phase !== 'active';
    el('bank').hidden = el('risk').hidden;
    el('resign').hidden = isFinal;
    el('replay').hidden = !isFinal; el('replay').disabled = false;
    HogKnuddelzehnInformation.render(next, previous, flags, selected); refreshControls();
  }
  function updateSelection(indexes) {
    var values = state.currentDice || [], valid = HogKnuddelzehnInteractions.scoringIndexes(values), dice = el('dice').querySelectorAll('.die'), models = el('dice').querySelectorAll('.hog-dice3d');
    if (disabled) { return; }
    selected = indexes || [];
    Array.prototype.forEach.call(dice, function (die, index) {
      var value = Number(die.getAttribute('data-dice-value')), scoring = valid.indexOf(index) !== -1, picked = selected.indexOf(index) !== -1;
      die.classList.toggle('selected', picked); die.setAttribute('aria-pressed', picked ? 'true' : 'false'); die.setAttribute('aria-label', value + (value === 1 ? ' Auge' : ' Augen') + (scoring ? ', wertend' : ', nicht wertend') + (picked ? ', ausgewählt' : ''));
    });
    Array.prototype.forEach.call(models, function (model, index) { model.classList.toggle('selected', selected.indexOf(index) !== -1); });
    refreshControls();
  }
  function pending(value, error) { flags.locked = !!value; flags.error = error || ''; refreshControls(); }
  window.HogKnuddelzehnRenderer = { present: present, updateSelection: updateSelection, pending: pending };
}());
