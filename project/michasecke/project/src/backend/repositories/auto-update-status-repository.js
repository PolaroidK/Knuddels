App._loadAutoUpdateStatus = function() {
  var stored = this._getAppObject(this.persistenceKeys.autoUpdateStatus, {});
  return stored && typeof stored === 'object' ? stored : {};
};

App._saveAutoUpdateStatus = function(status) {
  return this._setAppObject(this.persistenceKeys.autoUpdateStatus, status);
};
