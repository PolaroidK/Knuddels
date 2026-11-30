App._getGuestbook = function() {
  var entries = this._getAppObject(this.persistenceKeys.guestbook, []);
  return Object.prototype.toString.call(entries) === '[object Array]' ? entries : [];
};

App._saveGuestbook = function(entries) {
  return this._setAppObject(this.persistenceKeys.guestbook, entries.slice(0, 60));
};
