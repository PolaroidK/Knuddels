// Enthält die unveränderlichen Felder und Sonderwürfe des klassischen Gänsespiels.
HOG.game.createKnuddelgansRules = function () {
  var geese = [5, 9, 14, 18, 23, 27, 32, 36, 41, 45, 50, 54, 59];
  function type(position) {
    if (geese.indexOf(position) >= 0) { return 'goose'; }
    return ({ 6: 'bridge', 19: 'inn', 31: 'well', 42: 'maze', 52: 'prison', 58: 'death', 63: 'goal' })[position] || null;
  }
  function firstRollTarget(dice) {
    var key = dice.slice().sort().join('+');
    return key === '3+6' ? 26 : key === '4+5' ? 53 : null;
  }
  return { finish: 63, geese: geese.slice(), type: type, firstRollTarget: firstRollTarget };
};
