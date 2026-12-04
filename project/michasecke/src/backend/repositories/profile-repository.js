App._getProfile = function(user) {
  var profile = this._getUserObject(user, this.persistenceKeys.profile, {});
  return profile && typeof profile === 'object' ? profile : {};
};

App._saveProfile = function(user, profile) {
  this._setUserObject(user, this.persistenceKeys.profile, profile);
};
