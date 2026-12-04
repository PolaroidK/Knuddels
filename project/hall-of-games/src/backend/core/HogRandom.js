// Stellt eine injizierbare Zufallsquelle fuer Spielstart, Karten und KI-Entscheidungen bereit.
HOG.core.createRandom = function (source) {
  var roll = typeof source === 'function' ? source : Math.random;
  function next() { var value = Number(roll()); return isFinite(value) ? Math.max(0, Math.min(.9999999999999999, value)) : 0; }
  function chance(probability) { return next() < Math.max(0, Math.min(1, Number(probability) || 0)); }
  function index(length) { return length > 0 ? Math.floor(next() * length) : -1; }
  function pick(values) { return values && values.length ? values[index(values.length)] : null; }
  function shuffle(values) { var result = (values || []).slice(), at, value; for (at = result.length - 1; at > 0; at -= 1) { value = index(at + 1); var current = result[at]; result[at] = result[value]; result[value] = current; } return result; }
  return { next: next, chance: chance, index: index, pick: pick, shuffle: shuffle };
};
HOG.core.random = HOG.core.createRandom();
