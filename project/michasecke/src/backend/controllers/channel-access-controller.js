App._requireAllowedChannel = function(user) {
  if (this._isRunningInAllowedChannel()) return true;
  this._sendChannelRestrictionNotice(user);
  return false;
};
