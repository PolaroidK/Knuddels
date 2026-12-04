// Protokolliert den lokal berechneten Stoß für die serverseitige Regelentscheidung.
(function () {
  function create() {
    var firstBall, firstContact, rails, pockets, pocketed, scratch;
    function id(value) { return window.HogPoolBallIdsAreStrings ? String(value) : Number(value); }
    function reset() { firstBall = null; firstContact = false; rails = {}; pockets = {}; pocketed = []; scratch = false; }
    function record(type, one, two) {
      if (type === 'ball-ball' && !firstBall && (one.id === 'cue' || two.id === 'cue')) { firstBall = id(one.id === 'cue' ? two.id : one.id); firstContact = true; }
      if ((type === 'ball-rail' || type === 'ball-tip') && firstContact) { rails[String(one.id)] = true; }
      if (type === 'pocket') { if (one.id === 'cue') { scratch = true; } else { pocketed.push(id(one.id)); pockets[one.id] = Number(two); } }
    }
    function outcome(balls, power) { return { board: { balls: balls.map(function (ball) { return { id: ball.id, x: ball.x, y: ball.y, out: !!ball.out }; }) }, firstBall: firstBall, railBalls: Object.keys(rails), pockets: pockets, pocketed: pocketed, scratch: scratch, power: power }; }
    reset(); return { reset: reset, record: record, outcome: outcome };
  }
  window.HogPoolShotReport = { create: create };
}());
