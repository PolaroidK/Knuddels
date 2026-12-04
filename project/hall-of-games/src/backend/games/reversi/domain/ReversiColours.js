// Verwaltet die wählbaren Knuddel-Vorlagen einer Knuddelversi-Partie.
HOG.game.createReversiColours = function () {
  var COLOURS = ['blue', 'orange', 'green', 'pink', 'purple', 'red', 'turquoise', 'yellow'];
  var LABELS = { blue: 'Blau', orange: 'Orange', green: 'Grün', pink: 'Pink', purple: 'Lila', red: 'Rot', turquoise: 'Türkis', yellow: 'Gelb' };
  function valid(colour) { return COLOURS.indexOf(colour) >= 0; }
  return { list: function () { return COLOURS.slice(); }, valid: valid, label: function (colour) { return LABELS[colour] || LABELS.blue; }, computerFor: function (playerColour) { return COLOURS.filter(function (colour) { return colour !== playerColour; })[0]; } };
};
