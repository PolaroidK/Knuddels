// Der Build setzt die geprüfte redaktionelle Quelle ein; keine getrennten Laufzeitlisten.
(function () {
  var entries = /* HOG_PLAYER_NEWS */ [];
  HOG.core.playerNews = {
    list: function () { return entries.map(function (entry) { return { date: entry.date, title: entry.title, text: entry.text }; }); },
    gameDetails: function (id) {
      var entry = entries.filter(function (item) { return item.gameId === id; })[0];
      return entry ? entry.newsletter : '';
    }
  };
}());
