// Formuliert die einmalige, für beide Spieler gleiche Gruppenzuweisung.
HOG.game.formatEightBallGroupNotice = function (players, playerId, rival, group) {
  var player = players[0].id === String(playerId) ? players[0] : players[1];
  var own = group === 'voll' ? 'Volle' : 'Halbe';
  var other = group === 'voll' ? 'Halbe' : 'Volle';
  return player.nick + ': ' + own + ' · ' + rival.nick + ': ' + other + '.';
};
