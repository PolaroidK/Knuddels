// Gemeinsame, timerfreie Ablaufprüfung für Spiel-Sitzungen.
HOG.core.expireContacts = function (contacts, maxAge, active, expired) {
  var now = Date.now();
  Object.keys(contacts).forEach(function (playerId) { if (now - contacts[playerId] > maxAge) { expired(playerId, active(playerId)); } });
};
