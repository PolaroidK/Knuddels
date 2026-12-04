// Verwaltet ausschließlich die lokale Würfelauswahl und Knuddelzehn-Aktionen.
(function () {
  var indexes = [], locked = false, actions = {};
  function scoringIndexes(values) {
    var counts = [0, 0, 0, 0, 0, 0, 0], result = [], pairs = 0, face;
    values.forEach(function (value) { counts[value] += 1; });
    if (values.length === 6 && values.slice().sort().join('') === '123456') { return values.map(function (_, index) { return index; }); }
    for (face = 1; face <= 6; face += 1) { if (counts[face] === 2) { pairs += 1; } }
    if (pairs === 3) { return values.map(function (_, index) { return index; }); }
    for (face = 1; face <= 6; face += 1) { if (counts[face] >= 3) { values.forEach(function (value, index) { if (value === face) { result.push(index); } }); } }
    values.forEach(function (value, index) { if (result.indexOf(index) === -1 && (value === 1 || value === 5)) { result.push(index); } });
    return result;
  }
  function points(values) {
    var counts = [0, 0, 0, 0, 0, 0, 0], total = 0, used = 0, pairs = 0, face, amount;
    if (!values.length) { return 0; }
    values.forEach(function (value) { counts[value] += 1; });
    if (values.length === 6 && values.slice().sort().join('') === '123456') { return 1500; }
    for (face = 1; face <= 6; face += 1) { if (counts[face] === 2) { pairs += 1; } }
    if (pairs === 3) { return 750; }
    for (face = 1; face <= 6; face += 1) { amount = counts[face]; if (amount >= 3) { total += (face === 1 ? 1000 : face * 100) * Math.pow(2, amount - 3); used += amount; counts[face] = 0; } }
    total += counts[1] * 100 + counts[5] * 50; used += counts[1] + counts[5];
    return used === values.length ? total : 0;
  }
  function selected() { return indexes.slice(); }
  function setLocked(value) { locked = !!value; }
  function clear() { indexes = []; }
  function toggle(index, count) {
    var at;
    if (locked || index < 0 || index >= count) { return; }
    at = indexes.indexOf(index);
    if (at === -1) { indexes.push(index); } else { indexes.splice(at, 1); }
    if (actions.change) { actions.change(selected()); }
  }
  function bind(callbacks) {
    actions = callbacks || {};
    document.getElementById('dice').addEventListener('click', function (event) {
      var die = event.target.closest('[data-dice-index]');
      if (die && !die.disabled) { toggle(Number(die.getAttribute('data-dice-index')), Number(die.parentNode.getAttribute('data-count') || 0)); }
    });
    document.getElementById('roll').addEventListener('click', function () { if (!locked && actions.roll) { actions.roll(); } });
    document.getElementById('risk').addEventListener('click', function () { if (!locked && actions.risk) { actions.risk(selected()); } });
    document.getElementById('bank').addEventListener('click', function () { if (!locked && actions.bank) { actions.bank(selected()); } });
    document.getElementById('replay').addEventListener('click', function () { if (actions.replay) { actions.replay(); } });
    HogResignConfirmation.attach(document.getElementById('resign'), function () { if (actions.resign && actions.resign()) { document.getElementById('resign').disabled = true; } });
  }
  window.HogKnuddelzehnInteractions = { bind: bind, selected: selected, clear: clear, lock: setLocked, points: points, scoringIndexes: scoringIndexes };
}());
