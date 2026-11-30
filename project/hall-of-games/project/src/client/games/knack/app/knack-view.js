// Stellt Karten, Leben, Zeit und die eine maßgebliche Handlungsanzeige dar.
(function () {
  function create(onHand, onTable) {
    var state, flags = {}, renderedTable = [];
    function el(id) { return document.getElementById(id); }
    function locked() { return flags.pending || flags.moving || flags.resignArmed; }
    function time() {
      var seconds = state && state.turnDeadline ? Math.max(0, Math.ceil((state.turnDeadline - Date.now()) / 1000)) : null;
      el('timer').hidden = seconds === null; el('timer').textContent = seconds === null ? '' : seconds + ' s';
    }
    function player(entry, seat) {
      var root = document.createElement('article'), title = document.createElement('strong'), lives = document.createElement('div'), hand = document.createElement('small'), image, index;
      root.className = 'player player-seat-' + seat + ' colour-' + entry.colour + (entry.eliminated ? ' eliminated' : '') + (state.phase === 'active' && entry.id === state.turnId ? ' active' : '');
      title.textContent = entry.nick; title.title = entry.nick;
      root.setAttribute('aria-label', entry.nick + (entry.id === state.player.id ? ', deine Hand' : '') + (entry.id === state.turnId && state.phase === 'active' ? ', am Zug' : '') + ', ' + entry.lives + ' Leben' + (entry.swimming ? ', schwimmt' : entry.eliminated ? ', ausgeschieden' : ''));
      for (index = 0; index < 3; index += 1) {
        image = document.createElement('img'); image.src = HogKnackCards.asset('../../assets/figures/full/knuddel-' + entry.colour + '.png'); image.alt = ''; image.className = index >= entry.lives ? 'lost' : ''; lives.appendChild(image);
      }
      hand.className = 'opponent-hand';
      for (index = 0; index < entry.handCount; index += 1) { image = document.createElement('img'); image.src = HogFrenchCards.back(); image.alt = ''; hand.appendChild(image); }
      hand.setAttribute('aria-label', entry.handCount + ' verdeckte Karten');
      root.appendChild(title); root.appendChild(lives); root.appendChild(hand); return root;
    }
    function players() {
      var root = el('players'), own = state.players.map(function (entry) { return entry.id; }).indexOf(state.player.id), count = state.players.length;
      root.className = 'players players-' + count; root.textContent = '';
      state.players.forEach(function (entry, index) { root.appendChild(player(entry, (index - own + count) % count)); });
    }
    function cards() {
      var hand = el('hand'), table = el('table'); hand.textContent = ''; table.textContent = '';
      state.player.hand.forEach(function (entry) { hand.appendChild(HogKnackCards.card(entry, false, false, function () { onHand(entry); })); });
      state.table.forEach(function (entry) {
        var card = HogKnackCards.card(entry, false, false, function () { onTable(entry); });
        if (renderedTable.indexOf(entry.id) === -1) { card.classList.add('table-arrived'); } table.appendChild(card);
      });
      renderedTable = state.table.map(function (entry) { return entry.id; });
    }
    function hint() {
      var turn = state.players.filter(function (entry) { return entry.id === state.turnId; })[0];
      if (state.phase !== 'active') { return ''; }
      if (flags.error) { return flags.error; }
      if (flags.resignArmed) { return 'Aufgabe bestätigen oder abbrechen'; }
      if (flags.pending) { return 'Zug wird übernommen'; }
      if (flags.moving) { return 'Zug wird angezeigt'; }
      if (flags.notice) { return flags.notice; }
      if (state.turn !== 'you') { return state.action && state.action.notice || state.notice || (turn ? turn.nick + ' ist am Zug' : 'Warten'); }
      return flags.hand ? 'Tischkarte wählen' : flags.table ? 'Handkarte wählen' : state.knocker ? 'Letzter Zug: tauschen oder schieben' : 'Karten zum Tauschen wählen';
    }
    function selection(root, id) {
      Array.prototype.forEach.call(el(root).querySelectorAll('.knack-card'), function (card) {
        var selected = card.getAttribute('data-card-id') === id;
        card.disabled = locked() || state.phase !== 'active' || !state.legal.swap; card.classList.toggle('selected', selected); card.setAttribute('aria-pressed', String(selected));
      });
    }
    function refresh(nextFlags) {
      if (!state) { return; } flags = nextFlags;
      selection('hand', flags.hand); selection('table', flags.table);
      el('hand').classList.toggle('choose-target', !!flags.table); el('table').classList.toggle('choose-target', !!flags.hand);
      ['all', 'push', 'knock'].forEach(function (id) { el(id).disabled = locked() || state.phase !== 'active' || !state.legal[id]; });
      el('resign').hidden = state.phase === 'finished' || state.player.eliminated;
      el('resign').disabled = flags.pending || flags.moving || el('resign').hidden;
      el('resign').textContent = flags.resignArmed ? 'Wirklich aufgeben?' : 'Aufgeben'; el('resign').className = flags.resignArmed ? 'confirm-resign' : '';
      el('resign-cancel').hidden = !flags.resignArmed || el('resign').hidden; el('replay').hidden = state.phase !== 'finished' || flags.moving;
      el('hint').textContent = hint(); time();
    }
    function render(next, nextFlags, local) {
      state = next; flags = nextFlags; el('game').hidden = false;
      el('round').textContent = 'Runde ' + state.round; el('value').textContent = String(state.player.value).replace('.', ',');
      el('game').classList.toggle('settled', state.phase !== 'active');
      el('game').classList.toggle('finished', state.phase === 'finished');
      if (!local) { players(); cards(); }
      refresh(flags);
    }
    return { render: render, refresh: refresh, time: time };
  }
  window.HogKnackView = { create: create };
}());
