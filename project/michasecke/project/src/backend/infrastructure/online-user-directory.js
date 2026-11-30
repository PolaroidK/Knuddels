App._getOnlineInteractionTargets = function(user) {
  var targets = [];
  if (!this._isRunningInAllowedChannel()) return targets;
  var users = this._getOnlineHumanUsers();
  for (var i = 0; i < users.length; i++) {
    var current = users[i];
    if (String(current.getUserId()) !== String(user.getUserId())) {
      targets.push({ userId: String(current.getUserId()), nick: this._plainUserLabel(current) });
    }
  }
  targets.sort(function(a, b) {
    return a.nick.toLowerCase() < b.nick.toLowerCase() ? -1 : a.nick.toLowerCase() > b.nick.toLowerCase() ? 1 : 0;
  });
  return targets.slice(0, 50);
};
