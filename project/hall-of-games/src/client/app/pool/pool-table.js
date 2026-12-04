// Verbindet Tischzustand, Physik, Eingabe und die spezialisierten Renderer.
(function () {
  var core = window.HogPoolPhysicsCore, G = core.geometry();
  function create(root) {
    var headPlacement = false;
    var balls = [], cue, aim = { x: G.cue.x - .4, y: G.cue.y }, aimSet = false, power = 0, rolling = false, enabled = false, hand = false, steps = 0, targetSteps = 0, shotId, clientShotId, shotStartBoard, predicted = false, lag = 0, frame, resync = false, checksum = 0, update = function () {}, ended = function () {}, requested = function () {}, aimed = function () {}, controls, ballRenderer, cueRenderer, powerMeter, pocketTray, pocketTarget, shotReport = window.HogPoolShotReport.create(), powerHost = document.getElementById('pool-power-host') || root.parentNode, pocketHost = document.getElementById('pool-pocket-host') || root.parentNode;
    root.textContent = '';
    function point(event) { return HogPoolPointerSpace.point(root, event, G); }

    function vector() { var dx = aim.x - cue.x, dy = aim.y - cue.y, size = Math.sqrt(dx * dx + dy * dy) || 1; return { x: dx / size, y: dy / size }; }
    function setPower(value) { value = Number(value); power = Math.max(0, Math.min(100, isFinite(value) ? value : 0)); powerMeter.setPower(power); }
    function clearMotion(ball) { ball.vx = 0; ball.vy = 0; ball.wx = 0; ball.wy = 0; ball.wz = 0; return ball; }
    function copy(source, settled) { return clearMotion({ id: source.id, x: source.x, y: source.y, out: !!source.out, settled: !!settled }); }
    function install(board, settled) {
      var index;
      if (!board || !board.balls) { return false; }
      balls = board.balls.map(function (ball) { return copy(ball, settled); });
      cue = balls.filter(function (ball) { return ball.id === 'cue'; })[0];
      if (!cue) { return false; }
      pocketTray.reset(); ballRenderer.clear();
      for (index = 0; index < balls.length; index += 1) { ballRenderer.add(balls[index]); }
      return true;
    }
    function sameBoard(board) {
      var index, one, two, tolerance = .0005;
      if (!board || !board.balls || board.balls.length !== balls.length) { return false; }
      for (index = 0; index < balls.length; index += 1) {
        one = balls[index]; two = board.balls[index];
        if (!two || String(one.id) !== String(two.id) || !!one.out !== !!two.out || !one.out && (Math.abs(one.x - two.x) > tolerance || Math.abs(one.y - two.y) > tolerance)) { return false; }
      }
      return true;
    }
    function aimAt(at) {
      if (hand) {
        if (headPlacement && at.x > G.headString) { update({ status: 'Die Weiße muss im Kopffeld liegen.' }); return; }
        if (!core.legalPlacement(balls, at.x, at.y)) { root.classList.remove('ball-in-hand-valid'); root.classList.add('ball-in-hand-invalid'); update({ status: 'Die Weiße darf keine andere Kugel berühren.' }); return; }
        cue.x = at.x; cue.y = at.y; cue.out = false; hand = false; root.classList.remove('ball-in-hand-valid', 'ball-in-hand-invalid'); render(); return;
      }
      aim = at; aimSet = true; aimed({ dx: vector().x, dy: vector().y, power: power, cueX: cue.x, cueY: cue.y }); render();
    }
    powerMeter = window.HogPoolPowerMeter.create(powerHost); pocketTray = window.HogPoolPocketTray.create(pocketHost); pocketTarget = window.HogPoolPocketTarget.create(root, G);
    controls = window.HogPoolTableControls.create(root, { point: point, setPower: setPower, aim: aimAt, touchButton: document.getElementById('touch-shot'), shoot: function () { request(); }, canAim: function () { return enabled && !rolling; }, canCharge: function () { return enabled && !rolling && !hand && aimSet; } });
    window.addEventListener('hog:pool-view-change', function () { controls.reset(); });
    ballRenderer = window.HogPoolBallRenderer.create(root, G, function (ball) { pocketTray.store(ball); }); cueRenderer = window.HogPoolCueRenderer.create(root, G);
    function render() { ballRenderer.renderAll(balls); cueRenderer.render(cue, aim, rolling || !aimSet, balls); }
    function rack() {
      var row, column, id, spacing = Math.sqrt(3) * G.radius + .0001, board = { balls: [{ id: 'cue', x: G.cue.x, y: G.cue.y, out: false }] };
      for (row = 0; row < G.rack.length; row += 1) { for (column = 0; column < G.rack[row].length; column += 1) { id = G.rack[row][column]; board.balls.push({ id: id, x: G.foot.x + row * spacing, y: G.foot.y - row * G.radius + column * G.radius * 2, out: false }); } }
      install(board, true); aimSet = false; controls.reset(); powerMeter.setPower(0);
    }
    function tick(now) {
      var elapsed, count = 0;
      if (!frame) { frame = now; } elapsed = (now - frame) / 1000; frame = now; lag += elapsed;
      while (lag >= core.dt && count < 100 && steps < targetSteps && !core.still(balls)) { core.step(balls, shotReport.record, core.dt); lag -= core.dt; steps += 1; count += 1; }
      render();
      if (steps < targetSteps && !core.still(balls)) { requestAnimationFrame(tick); return; }
      if (steps >= targetSteps) { balls.forEach(clearMotion); }
      rolling = false; resync = checksum !== undefined && shotId && core.checksum(balls) !== checksum;
      if (resync) { update({ status: 'Prüfsumme weicht ab – Serverstand wird übernommen.' }); }
      ended(shotId, shotReport.outcome(balls, power));
    }
    function play(data) {
      if (rolling || !cue) { return; }
      shotId = data.shotId || data.clientShotId; clientShotId = data.clientShotId || null; predicted = !!clientShotId && !data.shotId; shotStartBoard = { balls: balls.map(function (ball) { return copy(ball, true); }) }; targetSteps = Number(data.steps) || 8000; checksum = data.checksum; steps = 0; lag = 0; frame = 0; aimSet = true; shotReport.reset();
      if (data.cueX === data.cueX && data.cueY === data.cueY) { cue.x = data.cueX; cue.y = data.cueY; cue.out = false; clearMotion(cue); }
      core.launch(cue, data); rolling = true; requestAnimationFrame(tick);
    }
    function accept(data) {
      if (!rolling || !clientShotId || clientShotId !== data.clientShotId) { return false; }
      shotId = data.shotId; predicted = false; return true;
    }
    function cancel() {
      if (!predicted || !shotStartBoard) { return; }
      rolling = false; install(shotStartBoard, true); resync = false; render();
    }
    function request() { var direction = vector(); if (!enabled || rolling || hand || !aimSet || power < 1) { return; } requested({ dx: direction.x, dy: direction.y, power: power, cueX: cue.x, cueY: cue.y }); }
    function load(board, immediate) {
      var before = {}, targets, started = 0;
      balls.forEach(function (ball) { before[String(ball.id)] = { x: ball.x, y: ball.y, out: ball.out }; });
      if (!install(board, true)) { return; }
      if (immediate || !resync) { resync = false; render(); return; }
      targets = balls.map(function (ball) { return { id: ball.id, x: ball.x, y: ball.y, out: ball.out }; });
      balls.forEach(function (ball) { var old = before[String(ball.id)]; if (old) { ball.x = old.x; ball.y = old.y; ball.out = old.out; ball.settled = false; } });
      resync = false;
      function blend(now) {
        var t, index, target, old;
        if (!started) { started = now; } t = Math.min(1, (now - started) / 200);
        for (index = 0; index < balls.length; index += 1) { target = targets[index]; old = before[String(balls[index].id)]; if (old) { balls[index].x = old.x + (target.x - old.x) * t; balls[index].y = old.y + (target.y - old.y) * t; balls[index].out = t === 1 ? target.out : old.out; } }
        render(); if (t < 1) { requestAnimationFrame(blend); }
      }
      requestAnimationFrame(blend);
    }
    window.addEventListener('resize', render); rack(); setTimeout(render, 0);
    return { reset: function () { rack(); pocketTarget.set(); render(); }, playShot: play, acceptShot: accept, cancelShot: cancel, previewShot: function (data) { aim = { x: cue.x + data.dx, y: cue.y + data.dy }; aimSet = true; render(); }, opponent: function () {}, loadBoard: load, matchesBoard: sameBoard, isRolling: function () { return rolling; }, isBallInHand: function () { return hand; }, canCharge: function () { return enabled && !rolling && !hand && aimSet; }, setShotPower: setPower, requestShot: request, setBallInHand: function (value, head) { hand = !!value; headPlacement = !!head; root.classList.toggle('ball-in-hand-valid', hand); }, setInteractionEnabled: function (value) { enabled = !!value; root.classList.toggle('ready', enabled); }, setEightTarget: function (index) { pocketTarget.set(index); }, onUpdate: function (callback) { update = callback; }, onShotEnd: function (callback) { ended = callback; }, onShotRequest: function (callback) { requested = callback; }, onAim: function (callback) { aimed = callback; } };
  }
  window.HogPoolTable = { create: create };
}());
