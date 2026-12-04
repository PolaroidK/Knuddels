// Zeigt die kompakte Spiele-Schaltfläche auch den bereits anwesenden Menschen.
HOG.core.showHeaderForPresentUsers = function (show) {
  var channel = KnuddelsServer.getChannel(), users = channel.getOnlineUsers(UserType.Human), opened = 0;
  users.forEach(function (user) { if (show(user)) { opened += 1; } });
  return opened;
};
