App.onUserJoined = function(user) {
  if (!this._isHumanUser(user) || !this._requireAllowedChannel(user)) return;
  var result;
  try { result = this._registerUserJoin(user); } catch (error) {
    this._logApplicationError('Besuch konnte nicht vollständig gespeichert werden: ' + error);
    this._sendPrivateText(user, 'Dein Besuch konnte nicht vollständig gespeichert werden. Bitte versuche es später erneut.');
    return false;
  }
  return this._presentApplicationResult(user, null, result);
};
