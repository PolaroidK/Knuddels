// Prüft ausschließlich die begrenzte Wurffolge mit dem bestehenden Physikkern, nie Clientpunkte.
HOG.game.createKatapultVerification = function (later) {
  var queue = [], running = {}, stopped = false;
  function pump() {
    if (stopped || !queue.length) { return; }
    var job = queue.shift(), done = false;
    try {
      if (!job.game) { job.game = HOG.game.HogKatapultMatch.create(job.proof.levelId); job.index = 0; job.ticks = 0; }
      for (var step = 0; step < 96 && !done; step += 1) {
        if (job.game.phase === 'finished') { done = true; break; }
        if (job.game.phase === 'aim') {
          if (job.index === job.proof.shots.length) { done = true; break; }
          var shot = job.proof.shots[job.index];
          if (job.game.ticks > shot[2]) { done = true; break; }
          if (job.game.ticks < shot[2] && job.game.world.sleeping) {
            job.game.ticks = shot[2]; job.game.world.time = shot[3]; continue;
          }
          if (job.game.ticks === shot[2]) {
            if (Math.abs(job.game.world.time - shot[3]) > 0.001) { done = true; break; }
            job.index += 1; job.game.launch(shot[0], shot[1]); job.ticks = 0;
          }
        }
        job.game.step(); job.game.consumeEvents();
        if (++job.ticks > 5400) { done = true; }
      }
      if (done) {
        delete running[job.id]; job.complete(job.game.result === 'won' && job.index === job.proof.shots.length ? job.game.score : null);
      } else { queue.push(job); }
    } catch (error) { delete running[job.id]; job.complete(null, true); }
    if (queue.length) { later(pump, 1); }
  }
  return {
    submit: function (id, proof, complete) {
      if (running[id]) {
        if (running[id].proof.id !== proof.id) { return false; }
        running[id].complete = complete; return true;
      }
      if (stopped || queue.length >= 20) { return false; }
      var job = { id: id, proof: proof, complete: complete }; running[id] = job; queue.push(job);
      if (queue.length === 1) { later(pump, 1); } return true;
    },
    stop: function () { stopped = true; queue = []; running = {}; }
  };
};
