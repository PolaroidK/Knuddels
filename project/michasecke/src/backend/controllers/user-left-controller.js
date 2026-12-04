App.onUserLeft = function(user) {
  if (!this._isHumanUser(user) || !this._isRunningInAllowedChannel()) return;
  var result = this._registerUserLeave(user);
  return this._presentApplicationResult(user, null, result);
};
