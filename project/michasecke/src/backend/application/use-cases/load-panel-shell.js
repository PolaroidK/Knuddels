App._loadPanelShell = function(user, feedback) {
  var payload = {}, source = feedback || {}, key, profile = this._getProfile(user);
  for (key in source) if (Object.prototype.hasOwnProperty.call(source, key)) payload[key] = source[key];
  var model = {
    profile: profile,
    points: this._loadUserNumber(user, this.persistenceKeys.profilePoints),
    attendanceMinutes: this._loadUserNumber(user, this.persistenceKeys.profileMinutes),
    nick: this._userNick(user), userId: this._userId(user), isAdmin: this._isMichaseckeAdmin(user), settings: this.settings
  };
  payload.shell = this._projectPanelShell(model);
  return { eventType: 'panelShell', payload: payload };
};
