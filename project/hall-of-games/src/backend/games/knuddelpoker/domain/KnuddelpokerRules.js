// Bewertet die fünf Würfel einer klassischen Pokerhand ohne Spielzustand.
HOG.game.createKnuddelpokerRules = function () {
  var LABELS = { high: 'Höchste Zahl', pair: 'Ein Paar', 'two-pair': 'Zwei Paare', three: 'Drilling', straight: 'Große Straße', full: 'Full House', four: 'Vierling', poker: 'Knuddelpoker' };
  var POINTS = { high: 1, pair: 2, 'two-pair': 3, three: 4, straight: 5, full: 6, four: 7, poker: 8 };
  function sorted(values) { return values.slice().sort(function (left, right) { return right - left; }); }
  function counts(values) { var result = [0, 0, 0, 0, 0, 0, 0]; values.forEach(function (value) { result[value] += 1; }); return result; }
  function facesWith(count, amount) { var result = []; for (var face = 6; face >= 1; face -= 1) { if (count[face] === amount) { result.push(face); } } return result; }
  function straight(values) { var text = values.slice().sort(function (left, right) { return left - right; }).join(''); return text === '12345' || text === '23456'; }
  function hand(id, tie) { return { id: id, label: LABELS[id], points: POINTS[id], tie: tie }; }
  function evaluate(values) {
    var count = counts(values), fives = facesWith(count, 5), fours = facesWith(count, 4), threes = facesWith(count, 3), pairs = facesWith(count, 2), single = facesWith(count, 1);
    if (fives.length) { return hand('poker', fives); }
    if (fours.length) { return hand('four', fours.concat(single)); }
    if (threes.length && pairs.length) { return hand('full', threes.concat(pairs)); }
    if (straight(values)) { return hand('straight', [Math.max.apply(null, values)]); }
    if (threes.length) { return hand('three', threes.concat(single)); }
    if (pairs.length === 2) { return hand('two-pair', pairs.concat(single)); }
    if (pairs.length) { return hand('pair', pairs.concat(single)); }
    return hand('high', sorted(values));
  }
  function compare(left, right) {
    var index, difference;
    if (left.points !== right.points) { return left.points - right.points; }
    for (index = 0; index < Math.max(left.tie.length, right.tie.length); index += 1) { difference = (left.tie[index] || 0) - (right.tie[index] || 0); if (difference) { return difference; } }
    return 0;
  }
  return { evaluate: evaluate, compare: compare, labels: LABELS };
};
