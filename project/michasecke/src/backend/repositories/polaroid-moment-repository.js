App._loadPolaroidMoments = function() {
  var records = this._getAppObject(this.persistenceKeys.polaroidMoments, []);
  return Object.prototype.toString.call(records) === '[object Array]' ? records : [];
};

App._savePolaroidMoments = function(records) {
  return this._setAppObject(this.persistenceKeys.polaroidMoments, records.slice(0, 60));
};
