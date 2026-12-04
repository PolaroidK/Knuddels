App._syncActivityProfileHighlights = function(user, profile) {
  if (!this._isRunningInAllowedChannel() || !user) return false;
  profile = profile || {};
  this._saveProfileMetric(user, this.persistenceKeys.profileInteractions, profile.interactions);
  return true;
};
