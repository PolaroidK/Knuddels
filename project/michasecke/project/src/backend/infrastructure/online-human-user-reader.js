App._getOnlineHumanUsers = function() {
  if (!KnuddelsServer.getChannel) return [];
  var channel = KnuddelsServer.getChannel();
  if (!channel || !channel.getOnlineUsers) return [];
  var humanType = typeof UserType !== 'undefined' ? UserType.Human : null;
  var users = humanType ? channel.getOnlineUsers(humanType) : channel.getOnlineUsers(), result = [];
  for (var i = 0; i < users.length; i++) if (this._isHumanUser(users[i])) result.push(users[i]);
  return result;
};
