// Persönlicher Fortschritt über den gemeinsamen HOG-Transport, mit bestätigtem Speichern und Wiederholung.
(function () {
  function create(onReady, onChange) {
    var wire = HogClientTransport.scope('hog:knuddelkatapult'), online = wire.available(), model = HogKatapultProgressState;
    var scores = {}, queue = [], pending = null, timer = null, failure = '', ready = false, loading = online, checking = false;
    var seed = model.snapshot(Client.pageData && Client.pageData.progress), sequence = 0;
    var label = document.getElementById('save-status'), retry = document.getElementById('save-retry'), banner = document.getElementById('save-state');
    function text() { return !online ? 'Vorschau · ohne Spielerspeicher' : failure || (loading ? 'Fortschritt wird geladen …' : pending || queue.length || checking ? 'Fortschritt wird gespeichert …' : 'Fortschritt gespeichert'); }
    function changed() { label.textContent = failure; banner.hidden = !failure; retry.hidden = !online || !failure; if (onChange) { onChange(); } }
    function apply(value) {
      var next = model.snapshot(value);
      Object.keys(next.scores).forEach(function (id) { scores[id] = Math.max(scores[id] || 0, next.scores[id]); });
      seed = next;
    }
    function begin() { if (!ready) { ready = true; loading = false; onReady(seed.currentLevel, scores); } }
    function failed() { failure = 'Noch nicht gespeichert. Bitte erneut versuchen.'; begin(); changed(); }
    function send() {
      if (!online || failure || pending || !queue.length) { changed(); return; }
      pending = queue[0];
      try { if (!wire.send(pending.action, pending.data)) { pending = null; failed(); return; } }
      catch (error) { pending = null; failed(); return; }
      timer = window.setTimeout(function () { pending = null; failed(); }, 15000); changed();
    }
    function enqueue(action, data, completed) {
      data.id = 'katapult-' + Date.now() + '-' + (++sequence) + '-' + HogClientRandom.token();
      if (action === 'select' && queue.length && queue[queue.length - 1] !== pending && queue[queue.length - 1].action === 'select') { queue.pop(); }
      queue.push({ action: action, data: data, completed: completed }); send();
    }
    wire.listen('progress', function (reply) {
      if (reply.progress) { apply(reply.progress); }
      checking = !!reply.pending;
      if (!pending && queue.length && reply.id === queue[0].data.id) { pending = queue[0]; }
      if (pending && reply.id === pending.data.id) {
        if (reply.pending && pending.action === 'complete') { changed(); return; }
        window.clearTimeout(timer);
        if (reply.ok) {
          if (pending.completed && typeof reply.score === 'number' && isFinite(reply.score)) { pending.completed(reply.score); }
          queue.shift(); pending = null; failure = ''; begin(); send();
        }
        else if (reply.invalid) { queue.shift(); pending = null; failure = 'Dieser Sieg konnte nicht bestätigt werden.'; begin(); }
        else { pending = null; failed(); }
      } else if (!pending && reply.ok === false) { failed(); }
      changed();
    });
    function again() {
      if (!online) { return; }
      failure = ''; if (!queue.length) { enqueue('connect', {}); } else { send(); }
    }
    retry.onclick = again;
    if (window.addEventListener) { window.addEventListener('online', function () { if (failure) { again(); } }); }
    apply(seed); changed();
    return {
      start: function () { if (online) { enqueue('connect', {}); } else { begin(); changed(); } },
      select: function (id) { if (online) { enqueue('select', { levelId: id }); } },
      complete: function (id, shots, score, completed) {
        if (online) { enqueue('complete', { levelId: id, shots: shots.map(function (shot) { return shot.slice(); }) }, completed); }
        else { scores[id] = Math.max(scores[id] || 0, score); if (completed) { completed(score); } changed(); }
      },
      text: text
    };
  }
  window.HogKatapultProgress = { create: create };
}());
