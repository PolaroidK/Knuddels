App._recordActivity = function(user, type, text) {
  if (!this._isRunningInAllowedChannel()) return false;
  var activities = this._loadActivities();
  activities.unshift({ id: this._newId('activity'), type: type, nick: this._userNick(user), text: this._plainActivityText(text), createdAt: new Date().getTime() });
  return this._saveActivities(activities);
};
