// Bindet die zentrale Lobbyfarbe an die wiederverwendbaren 3D-Spielwürfel.
(function () {
  var assets = { red:'red', yellow:'yellow', blue:'blue', green:'green', orange:'orange', purple:'purple', pink:'pink', turquoise:'turquoise' };
  function value(colour) { return assets[colour] || 'red'; }
  function activate(colour) {
    var resolved = value(colour);
    document.body.setAttribute('data-hog-dice-set', 'player');
    document.body.setAttribute('data-hog-dice-colors', resolved);
    return resolved;
  }
  window.HogPlayerDiceColours = { activate:activate, value:value };
}());
