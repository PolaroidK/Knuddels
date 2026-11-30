App._findInteractionTarget = function(user, targetUserId) {
  var wantedId = this._cleanText(targetUserId, 40);
  if (!wantedId) return null;
  var users = this._getOnlineHumanUsers();
  for (var i = 0; i < users.length; i++) {
    if (String(users[i].getUserId()) === wantedId && wantedId !== String(user.getUserId())) return users[i];
  }
  return null;
};
