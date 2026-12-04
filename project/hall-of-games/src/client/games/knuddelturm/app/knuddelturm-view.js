// Spielzustände warten auf die sichtbare Klotzbewegung und den tatsächlichen Einsturzabschluss.
(function () {
  var sounds = window.HogGameSounds && HogGameSounds.create();
  function ready() { if (sounds && state && !failed) { sounds.update({id:state.id,active:state.phase !== 'finished',myTurn:state.turn === 'you',deadline:state.turnDeadline,outcome:state.phase==='finished' && state.result && state.result.winner==='you' ? 'won' : '',restored:state.restore}); } }
  var state = null, scene = null, failed = false, busy = false, pending = false, errorText = '', queue = [], lastKey = '', resultKey = '';
  function el(id) { return document.getElementById(id); }
  function key(next) { return [next.id, next.moves, next.phase, next.turn, next.selectedId, next.result && next.result.reason, window.HogGameNotice && HogGameNotice.critical(next)].join(':'); }
  function unavailable(error) {
    failed = true; el('webgl-fallback').hidden = false;
    el('webgl-fallback').textContent = '3D-Ansicht nicht verfügbar: ' + (error.message || error) + ' Bitte WebGL aktivieren.';
  }
  function initialise() {
    if (scene || failed) { return scene; }
    try {
      if (!window.HogTowerThree) { throw new Error('Das lokale Three.js-Bundle wurde nicht geladen.'); }
      scene = HogTowerThree.create(el('tower-canvas'), el('camera-reset'), function (id) { HogTowerInteractions.pick(id); }, function (direction, force) { HogTowerInteractions.pull(direction, force); }, function (layer, slot) { HogTowerInteractions.place(layer, slot); });
      el('webgl-fallback').hidden = true;
    } catch (error) { unavailable(error); }
    return scene;
  }
  function status() {
    if (!state) { return; }
    var finished = state.phase === 'finished', critical = window.HogGameNotice && HogGameNotice.critical(state), text = '';
    if (!finished) {
      text = errorText || critical || (busy ? 'Klotzbewegung wird angezeigt …' : pending ? 'Zug wird bestätigt …' : state.canPull ? 'Klotz längs herausziehen' : state.canPlace ? 'Oben eine goldene Einlegekontur wählen' : state.turn === 'you' ? 'Gold umrandeten Klotz wählen' : 'Gegnerzug beobachten');
    }
    el('selection').textContent = text; el('selection').classList.toggle('selection--error', !!errorText && !finished);
    el('resign').disabled = busy || pending || finished;
  }
  function present(next) {
    state = next; el('game').hidden = false;
    el('turn').textContent = next.turnNick; el('turn').title = next.turnNick;
    var finished = next.phase === 'finished', margin = Number(next.stability);
    el('game').classList.toggle('tower-game--finished', finished); el('turn-card').parentNode.hidden = finished;
    el('resign').hidden = finished; el('turn-card').hidden = finished; el('tower-controls').hidden = finished;
    el('tower-layout').classList.toggle('tower-layout--solo', finished);
    el('clock').textContent = next.turnDeadline ? Math.max(0, Math.ceil((next.turnDeadline - Date.now()) / 1000)) + ' s' : '';
    el('stability').style.width = Math.max(8, Math.min(100, 52 + margin * 36)) + '%';
    el('stability-status').textContent = margin < .1 ? 'Vorsichtig – der Turm kippt leicht' : 'Der Turm wackelt';
    el('stability-card').hidden = finished || margin >= .35;
    status();
  }
  function drain() {
    if (busy || !queue.length) { return; }
    var next = queue.shift(), landed = state && state.id === next.id && state.held && !next.held && next.phase !== 'finished' && !next.restore && window.HogSound ? HogSound.cue('piece-place') : null;
    if (sounds) { sounds.pause(); } busy = true; pending = false; errorText = ''; present(next);
    var rendered = initialise() ? scene.update(Object.assign({}, next, HogTowerBlock.state(next))) : null;
    Promise.resolve(rendered).then(function () {
      busy = false; if (landed) { landed(); } ready();
      if (next.result && resultKey !== key(next)) {
        resultKey = key(next); el('scene-message-title').textContent = next.result.winner === 'you' ? 'Du gewinnst!' : 'Partie verloren';
        el('scene-message-copy').textContent = next.result.reason; el('scene-message').hidden = false;
        if (window.HogDefeat) { HogDefeat.play(next, next.phase === 'finished' && next.result.winner === 'opponent'); }
      }
      status(); drain();
    }).catch(function (error) { busy = false; unavailable(error); status(); });
  }
  function render(next) {
    var nextKey = key(next);
    if (nextKey === lastKey) { if (state && !queue.length) { state.turnDeadline = next.turnDeadline; if (!busy) { ready(); } } return; }
    lastKey = nextKey; queue.push(next); drain();
  }
  function showError(text) {
    pending = false; if (sounds && state && state.phase !== 'finished') { sounds.error(); } if (state && state.phase !== 'finished') { errorText = text; }
    if (scene) { scene.cancelPull(); } status();
  }
  function request(action, allowed) {
    if (!state || state.phase === 'finished' || busy || pending || allowed && !allowed(state)) { return false; }
    errorText = ''; pending = true; status();
    if (action() === false) { showError('Die Verbindung ist gerade unterbrochen. Bitte erneut versuchen.'); return false; }
    return true;
  }
  window.HogTowerView = { render:render, state:function () { return state; }, request:request, showError:showError, resetCamera:function () { if (scene) { scene.reset(); } } };
}());
