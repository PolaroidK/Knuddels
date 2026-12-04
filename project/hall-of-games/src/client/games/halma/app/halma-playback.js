// Trennt ausstehende Anfragen, sichtbare Bewegungen und nachfolgende Serverstände.
(function () {
  function create(view) {
    var state = null, shown = null, pending = null, animating = false, awaiting = false;
    function locked() { return awaiting || animating; }
    function render() { if (state) { view.render(state, locked()); } }
    function drain() {
      var next = pending, events, working;
      if (animating || !next) { return; }
      pending = null;
      if (!shown || shown.id !== next.id) { shown = next; state = next; render(); return; }
      events = (next.events || []).filter(function (event) { return event.seq > shown.eventSeq; });
      if (!events.length) { shown = next; state = next; render(); return; }
      working = JSON.parse(JSON.stringify(next));
      // Der nächste vollständige Stand enthält bereits alle Endpositionen.
      events.slice().reverse().forEach(function (event) {
        if (event.type === 'move') { working.pieces.forEach(function (piece) { if (piece.id === event.token) { piece.position = event.from; } }); }
      });
      state = working; animating = true; render();
      function play(index) {
        var event = events[index];
        if (!event) {
          animating = false; shown = next; state = next; render(); drain(); return;
        }
        view.animate(working, event, function () {
          if (event.type === 'move') { working.pieces.forEach(function (piece) { if (piece.id === event.token) { piece.position = event.to; } }); }
          working.eventSeq = event.seq; render(); play(index + 1);
        });
      }
      play(0);
    }
    return {
      accept: function (next) {
        if (!next || state && next.id === state.id && next.eventSeq < state.eventSeq || pending && next.id === pending.id && next.eventSeq < pending.eventSeq) { return false; }
        awaiting = false; pending = next; drain(); return true;
      },
      request: function (work, options) {
        var sent;
        if (!state || state.phase !== 'active' || state.turn !== 'you' && !(options && options.anyTurn) || locked()) { return false; }
        awaiting = true; render();
        try { sent = work(); } catch (error) { sent = false; }
        if (sent === false) { awaiting = false; render(); view.error('Der Zug konnte nicht gesendet werden. Bitte versuche es erneut.'); }
        return sent !== false;
      },
      error: function (error) { awaiting = false; render(); view.error(error && error.message || 'Das war gerade nicht möglich.'); },
      locked: locked
    };
  }
  window.HogHalmaPlayback = { create: create };
}());
