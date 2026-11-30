// Prüft Berechtigungen für die HOG-Verwaltung und meldet abgewiesene Zugriffe.
HOG.ui.createGameAccessPermissions = function (reserve) {
  function id(user) { return String(user.getUserId()); }
  function moderator(user) { return !!(user && user.isChannelModerator && user.isChannelModerator()); }
  function reserveOwner(user) { return !!(reserve && reserve.isOwner && reserve.isOwner(user)); }
  function manager(user) { return !!(user && user.isAppManager && user.isAppManager()); }
  function tell(user, text) { var bot = KnuddelsServer.getDefaultBotUser ? KnuddelsServer.getDefaultBotUser() : null; if (bot && bot.sendPrivateMessage) { bot.sendPrivateMessage(text, [user]); } }
  return { id: id, moderator: moderator, reserveOwner: reserveOwner, manager: manager, allowed: function (user) { return moderator(user) || reserveOwner(user); }, tell: tell };
};
