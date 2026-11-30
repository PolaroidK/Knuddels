App._finishUpdateCheck = function(status) {
  this._saveAutoUpdateStatus(status);
  this._autoUpdateInProgress = false;
  return this._getAutoUpdateStatus();
};
