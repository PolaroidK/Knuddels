// Ordnet vollständige HOG-Zustände und ihr begrenztes Animationsjournal.
(function () {
  function copy(value) { return JSON.parse(JSON.stringify(value)); }
  function create(view) {
    var visual, latest, queue = [], sequence = 0, animating = false, awaiting = false, catchingUp = false;
    function locked() { return animating || awaiting || queue.length > 0; }
    function paint() { if (visual) { view.render(visual, locked(), animating); } }
    function adopt() { visual = copy(latest); sequence = latest.eventSeq; queue = []; catchingUp = false; paint(); }
    function play() {
      var event;
      if (animating) { return; }
      if (catchingUp || !queue.length) { adopt(); return; }
      event = queue.shift(); animating = true; paint();
      view.animate(visual, event, function () {
        view.apply(visual, event); animating = false;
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
        events = (next.events || []).filter(function (event) { return event.seq > sequence; }).sort(function (left, right) { return left.seq - right.seq; });
        if (next.eventSeq > sequence && (!events.length || events[0].seq > sequence + 1)) {
          queue = []; catchingUp = true; sequence = next.eventSeq;
          if (!animating) { adopt(); } return true;
        }
        events.forEach(function (event) { queue.push(event); sequence = event.seq; });
        if (!animating) { play(); } return true;
      },
      request: function (work, action) {
        var sent;
        if (!visual || locked() || !view.accepts(visual, action)) { return false; }
        awaiting = true; paint();
        try { sent = work(); } catch (error) { sent = false; }
        if (sent === false) { awaiting = false; paint(); view.error('Die Aktion konnte nicht gesendet werden. Bitte versuche es erneut.'); }
        return sent !== false;
      },
      error: function (error) { awaiting = false; paint(); view.error(error && error.message || 'Das war gerade nicht möglich.'); },
      locked: locked
    };
  }
  window.HogEventPlayback = { create: create };
}());
