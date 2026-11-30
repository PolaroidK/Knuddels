// Ordnet begrenzte Rennereignisse, vollständige Wiederaufnahme und ausstehende Eingaben.
(function () {
  function copy(value) { return JSON.parse(JSON.stringify(value)); }
  function create(view) {
    var visual, latest, queue = [], queuedSeq = 0, animating = false, awaiting = false, catchingUp = false;
    function locked() { return animating || awaiting || queue.length > 0; }
    function paint() { if (visual) { view.render(visual, locked(), animating); } }
    function adopt() { visual = copy(latest); queuedSeq = latest.eventSeq; queue = []; catchingUp = false; paint(); }
    function play() {
      var event;
      if (animating) { return; }
      if (catchingUp || !queue.length || visual.resigned) { adopt(); return; }
      event = queue.shift(); animating = true; paint();
      view.animate(visual, event, function () {
        view.apply(visual, event); animating = false;
        // Der sichtbare Zwischenstand wird erst nach abgeschlossener Bewegung neu gezeichnet.
        view.render(visual, true, false); play();
      });
    }
    return {
      receive: function (next) {
        var events;
        if (!next || latest && next.id === latest.id && next.eventSeq < latest.eventSeq) { return false; }
        latest = next; awaiting = false;
        if (!visual) { adopt(); return true; }
        if (visual.id !== next.id || catchingUp) { catchingUp = true; if (!animating) { adopt(); } return true; }
        if (visual.resigned && !animating) { adopt(); return true; }
        events = (next.events || []).filter(function (event) { return event.seq > queuedSeq; });
        events.sort(function (left, right) { return left.seq - right.seq; });
        if (next.eventSeq > queuedSeq && (!events.length || events[0].seq > queuedSeq + 1)) {
          queue = []; catchingUp = true; queuedSeq = next.eventSeq;
          if (!animating) { adopt(); } return true;
        }
        events.forEach(function (event) { queue.push(event); queuedSeq = event.seq; });
        if (!animating) { play(); } return true;
      },
      request: function (work, options) {
        var sent;
        if (!visual || locked() || visual.resigned || visual.phase === 'finished' || visual.turn !== 'you' && !(options && options.anyTurn)) { return false; }
        awaiting = true; paint();
        try { sent = work(); } catch (error) { sent = false; }
        if (sent === false) { awaiting = false; paint(); view.error('Die Aktion konnte nicht gesendet werden. Bitte versuche es erneut.'); }
        return sent !== false;
      },
      error: function (error) { awaiting = false; paint(); view.error(error && error.message || 'Das war gerade nicht möglich.'); },
      locked: locked
    };
  }
  window.HogRennenPlayback = { create: create };
}());
