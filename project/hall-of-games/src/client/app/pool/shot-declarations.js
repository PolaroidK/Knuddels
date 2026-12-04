// Kapselt die optionalen 8-Ball-Ansagen, ohne die Tischinteraktion zu vermischen.
(function () {
  function create(root) {
    var box = root, ball = document.getElementById('called-ball'), pocket = document.getElementById('called-pocket'), safety = document.getElementById('safety-shot');
    function active() { return safety.getAttribute('aria-pressed') === 'true'; }
    function update(state, enabled) {
      var rules = state && state.rules || {}, call = rules.callShot && !state.breakShot, safe = !!rules.safetyShots;
      box.hidden = !call && !safe;
      ball.parentNode.hidden = !call || active(); safety.hidden = !safe;
      ball.disabled = !enabled || active(); pocket.disabled = !enabled || active(); safety.disabled = !enabled;
      if (!safe || !enabled) { safety.setAttribute('aria-pressed', 'false'); }
    }
    function append(data, state) {
      var rules = state && state.rules || {};
      data.safety = active();
      if (rules.callShot && !state.breakShot && !data.safety) { data.callBall = Number(ball.value); data.callPocket = Number(pocket.value); }
      return data;
    }
    safety.addEventListener('click', function () { if (!safety.disabled) { safety.setAttribute('aria-pressed', active() ? 'false' : 'true'); ball.parentNode.hidden = active(); } });
    return { append: append, update: update };
  }
  window.HogShotDeclarations = { create: create };
}());
