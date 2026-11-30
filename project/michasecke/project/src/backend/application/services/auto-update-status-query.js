App._getAutoUpdateStatus = function() {
  return this._projectAutoUpdateStatus(this._loadAutoUpdateStatus(), this.settings, this._getRunningAppVersion());
};
