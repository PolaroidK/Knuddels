// Bewertet gültige Zehntausend-Auswahlen und findet sichere Würfelsets.
HOG.game.createKnuddelzehnRules = function () {
  var BASE = [0, 1000, 200, 300, 400, 500, 600];
  function counts(values) { var result = [0, 0, 0, 0, 0, 0, 0]; values.forEach(function (value) { result[value] += 1; }); return result; }
  function sorted(values) { return values.slice().sort(function (left, right) { return left - right; }); }
  function straight(values) { return values.length === 6 && sorted(values).join('') === '123456'; }
  function threePairs(count) { var pairs = 0, face; for (face = 1; face <= 6; face += 1) { if (count[face] === 2) { pairs += 1; } } return pairs === 3; }
  function score(values) {
    var count = counts(values), total = 0, used = 0, face, amount, multiplier;
    if (!values.length) { return { valid: false, points: 0, label: '' }; }
    if (straight(values)) { return { valid: true, points: 1500, label: 'Straße' }; }
    if (threePairs(count)) { return { valid: true, points: 750, label: 'Drei Paare' }; }
    for (face = 1; face <= 6; face += 1) {
      amount = count[face];
      if (amount >= 3) { multiplier = Math.pow(2, amount - 3); total += BASE[face] * multiplier; used += amount; count[face] = 0; }
    }
    total += count[1] * 100 + count[5] * 50; used += count[1] + count[5];
    return { valid: used === values.length, points: used === values.length ? total : 0, label: used === values.length ? 'Würfelwert' : '' };
  }
  function selection(values, indexes) {
    var unique = [], chosen = [], invalid = false;
    (Array.isArray(indexes) ? indexes : []).forEach(function (index) { if (!Number.isInteger(index) || index < 0 || index >= values.length || unique.indexOf(index) !== -1) { invalid = true; return; } unique.push(index); chosen.push(values[index]); });
    var result = score(chosen); result.indexes = unique; result.values = chosen; result.valid = result.valid && !invalid; return result;
  }
  function scoringIndexes(values) {
    var count = counts(values), result = [], face;
    if (straight(values) || threePairs(count)) { return values.map(function (_, index) { return index; }); }
    for (face = 1; face <= 6; face += 1) { if (count[face] >= 3) { values.forEach(function (value, index) { if (value === face) { result.push(index); } }); } }
    values.forEach(function (value, index) { if (result.indexOf(index) === -1 && (value === 1 || value === 5)) { result.push(index); } });
    return result;
  }
  function hasScore(values) { return scoringIndexes(values).length > 0; }
  return { score: score, selection: selection, scoringIndexes: scoringIndexes, hasScore: hasScore, description: 'Einser 100, Fünfer 50, Drillinge und höher, drei Paare oder Straße zählen.' };
};
