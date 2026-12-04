// Gemeinsame Kartenfamilie: logische Karten-IDs bleiben unabhängig von der Grafikversion.
(function () {
  var suits = { H: 'Herz', D: 'Karo', S: 'Pik', C: 'Kreuz' }, ranks = { J: 'Bube', Q: 'Dame', K: 'König', A: 'Ass' };
  function asset(path) { return window.HogAssetUrl ? HogAssetUrl(path) : path; }
  function imagePath(card) {
    var suffix = card.rank === '10' ? '-corrected-v2' : ranks[card.rank] && card.rank !== 'A' ? '-court-v2' : '';
    return asset('../../assets/cards/french/' + card.suit + '-' + card.rank + suffix + '.png');
  }
  function label(card) { return (ranks[card.rank] || card.rank) + ' ' + suits[card.suit]; }
  window.HogFrenchCards = { imagePath: imagePath, label: label, back: function () { return asset('../../assets/cards/french/back.png'); } };
}());
