// Verbindet Knack-Auswahl, sofortige Eingabesicherung und die geordnete Zugdarstellung.
(function () {
  var sounds = window.HogGameSounds && HogGameSounds.create({startSound:'card-shuffle'});
  var state, selectedHand = null, selectedTable = null, resignArmed = false, pending = false, moving = false, error = '', notice = '', noticeTimer, resultKey = '';
  var view = HogKnackView.create(selectHand, selectTable);
  function el(id) { return document.getElementById(id); }
  function flags() { return { hand: selectedHand, table: selectedTable, resignArmed: resignArmed, pending: pending, moving: moving, error: error, notice: notice }; }
  function canSelect() { return state && state.legal.swap && !pending && !moving && !resignArmed; }
  function dispatch(action, args) {
    var legal = { swap: 'swap', swapAll: 'all', push: 'push', knock: 'knock' }, sent;
    if (!state || pending || moving || state.phase === 'finished' || state.player.eliminated || legal[action] && (state.phase !== 'active' || !state.legal[legal[action]])) { return false; }
    pending = true; error = ''; notice = ''; view.refresh(flags());
    sent = HogKnackTransport[action].apply(null, args || []);
    if (sent === false) { pending = false; error = 'Der Zug konnte nicht gesendet werden.'; view.refresh(flags()); }
    return sent !== false;
  }
  function swapIfReady() {
    var hand = selectedHand, table = selectedTable;
    if (!hand || !table) { render(state); return; }
    selectedHand = null; selectedTable = null; dispatch('swap', [hand, table]);
  }
  function selectHand(entry) { if (!canSelect()) { return; } notice = ''; selectedHand = selectedHand === entry.id ? null : entry.id; swapIfReady(); }
  function selectTable(entry) { if (!canSelect()) { return; } notice = ''; selectedTable = selectedTable === entry.id ? null : entry.id; swapIfReady(); }
  function reveal() {
    if (sounds && state && !moving) { sounds.update({id:state.id,active:state.phase === 'active' && !state.player.eliminated,myTurn:state.turn === 'you',deadline:state.turnDeadline,outcome:state.phase==='finished' && state.winnerId===state.player.id && !state.personalExit && !state.player.resigned ? 'won' : '',restored:state.restore}); }
    var key;
    if (!state || moving || state.phase === 'active') { return; }
    key = JSON.stringify([state.round, state.phase, state.result, state.winnerId]);
    if (key !== resultKey) {
      resultKey = key; HogKnackResults.render(state);
      if (window.HogDefeat) { HogDefeat.play(state, state.phase === 'finished' && !state.player.resigned && (state.personalExit ? state.player.eliminated === true : !!state.winnerId && state.winnerId !== state.player.id)); }
    }
  }
  function render(next) {
    var localSelection = state === next, old = el('reveal');
    state = next;
    if (!localSelection) { selectedHand = null; selectedTable = null; resignArmed = false; }
    pending = false; error = '';
    if (!localSelection) {
      notice = ''; if (noticeTimer) { clearTimeout(noticeTimer); }
      if (next.action && next.action.actor !== next.player.id) { notice = next.action.notice || ''; }
    }
    if (old && (next.phase === 'active' || moving)) { old.hidden = true; }
    view.render(next, flags(), localSelection); reveal();
  }
  function motion(value) {
    moving = value; if (value && sounds) { sounds.pause(); }
    if (!value && notice) {
      noticeTimer = setTimeout(function () { notice = ''; view.refresh(flags()); }, 1200);
    }
    view.refresh(flags()); reveal();
  }
  ['all', 'push', 'knock'].forEach(function (id) { el(id).onclick = function () { if (!resignArmed) { selectedHand = null; selectedTable = null; dispatch(id === 'all' ? 'swapAll' : id); } }; });
  el('resign').onclick = function () {
    if (!state || moving || pending || state.phase === 'finished' || state.player.eliminated) { return; }
    notice = '';
    if (!resignArmed) { resignArmed = true; render(state); return; }
    resignArmed = false; dispatch('resign');
  };
  el('resign-cancel').onclick = function () { if (pending || moving) { return; } resignArmed = false; render(state); };
  el('replay').onclick = function () { if (state && state.phase === 'finished' && !moving) { HogKnackTransport.replay(); } };
  HogKnackTransport.onState(HogKnackMotion.receive(render, motion));
  HogKnackTransport.onError(function (message) { if (sounds && state && state.phase === 'active' && !state.player.eliminated) { sounds.error(); } pending = false; resignArmed = false; error = message.message || 'Dieser Zug ist nicht möglich.'; view.refresh(flags()); });
  el('version').textContent = window.Client && Client.pageData ? 'v' + Client.pageData.version : '';
  HogKnackTransport.connect(); setInterval(view.time, 1000);
}());
