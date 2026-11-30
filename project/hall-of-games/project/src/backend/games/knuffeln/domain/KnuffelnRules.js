// Wertet die klassischen Knuffeln-Kategorien ausschließlich aus fünf Würfeln aus.
HOG.game.createKnuffelnRules = function () {
  var CATEGORIES = [
    { id: 'ones', label: 'Einser', group: 'Oben' }, { id: 'twos', label: 'Zweier', group: 'Oben' }, { id: 'threes', label: 'Dreier', group: 'Oben' }, { id: 'fours', label: 'Vierer', group: 'Oben' }, { id: 'fives', label: 'Fünfer', group: 'Oben' }, { id: 'sixes', label: 'Sechser', group: 'Oben' },
    { id: 'three-kind', label: 'Dreier Pasch', group: 'Unten' }, { id: 'four-kind', label: 'Vierer Pasch', group: 'Unten' }, { id: 'full-house', label: 'Full House', group: 'Unten' }, { id: 'small-straight', label: 'Kleine Straße', group: 'Unten' }, { id: 'large-straight', label: 'Große Straße', group: 'Unten' }, { id: 'knuffeln', label: 'Knuffel', group: 'Unten' }, { id: 'chance', label: 'Chance', group: 'Unten' }
  ];
  function total(dice) { return dice.reduce(function (sum, value) { return sum + value; }, 0); }
  function counts(dice) { var result = [0, 0, 0, 0, 0, 0, 0]; dice.forEach(function (value) { result[value] += 1; }); return result; }
  function hasStraight(dice, size) { var text = dice.filter(function (value, index, all) { return all.indexOf(value) === index; }).sort().join(''); return size === 4 ? /1234|2345|3456/.test(text) : text === '12345' || text === '23456'; }
  function score(id, dice) {
    var count = counts(dice), sum = total(dice), upper = ['ones', 'twos', 'threes', 'fours', 'fives', 'sixes'].indexOf(id), values = count.slice(1), highest = Math.max.apply(null, values);
    if (upper !== -1) { return count[upper + 1] * (upper + 1); }
    if (id === 'three-kind') { return highest >= 3 ? sum : 0; }
    if (id === 'four-kind') { return highest >= 4 ? sum : 0; }
    if (id === 'full-house') { return values.indexOf(3) !== -1 && values.indexOf(2) !== -1 ? 25 : 0; }
    if (id === 'small-straight') { return hasStraight(dice, 4) ? 30 : 0; }
    if (id === 'large-straight') { return hasStraight(dice, 5) ? 40 : 0; }
    if (id === 'chance') { return sum; }
    return highest === 5 ? 50 : 0;
  }
  function result(card) {
    var upper = ['ones', 'twos', 'threes', 'fours', 'fives', 'sixes'].reduce(function (sum, id) { return sum + (card[id] || 0); }, 0), points = CATEGORIES.reduce(function (sum, category) { return sum + (card[category.id] || 0); }, 0), bonus = upper >= 63 ? 35 : 0;
    return { upper: upper, bonus: bonus, total: points + bonus };
  }
  return { categories: CATEGORIES, score: score, result: result };
};
