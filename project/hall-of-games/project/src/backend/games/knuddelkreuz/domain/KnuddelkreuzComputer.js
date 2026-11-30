// Entscheidet Computerzuege ausschliesslich aus der persoenlichen Snapshot-Projektion.
HOG.game.createKnuddelkreuzComputer = function () {
  function highest(options) { return options.slice().sort(function (left, right) { return right.value - left.value; })[0] || null; }
  return { chooseWhite: function (view, level) { var options = view.whiteOptions || []; if (level === 'easy' && options.length) { return options[Math.floor((((HOG.core && HOG.core.random && HOG.core.random.next) || function () { return 0.5; }))() * options.length)]; } return highest(options); }, chooseColour: function (view, level) { var options = view.colourOptions || []; if (level === 'easy' && options.length) { return options[Math.floor((((HOG.core && HOG.core.random && HOG.core.random.next) || function () { return 0.5; }))() * options.length)]; } return highest(options); } };
};
