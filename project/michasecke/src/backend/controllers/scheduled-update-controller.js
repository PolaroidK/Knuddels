App._runScheduledUpdateCheck = function(reason) {
  return this._sendScheduledUpdateResult(this._checkScheduledUpdates(reason));
};
