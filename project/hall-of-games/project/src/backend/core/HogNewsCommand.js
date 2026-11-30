// Sendet dieselben redaktionellen Nachrichten ausführlich und ausschließlich privat.
HOG.core.createNewsCommand = function (tell) {
  function line(entry) { return '• _' + entry.date + ' · ' + entry.title + '_°#°' + entry.text; }
  return function (user) { tell(user, '🕹️ _Hall of Games – vollständige Update-News_°#°' + HOG.core.playerNews.list().map(line).join('°#°°#°')); };
};
