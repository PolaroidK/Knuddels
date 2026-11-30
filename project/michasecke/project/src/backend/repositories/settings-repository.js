App._loadStoredSettings = function() {
  return this._getAppObject(this.persistenceKeys.settings, {});
};

App._saveStoredSettings = function(settings) {
  return this._setAppObject(this.persistenceKeys.settings, settings);
};
