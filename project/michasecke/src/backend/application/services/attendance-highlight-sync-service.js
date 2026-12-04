App._updateAttendanceProfileHighlight = function(user, visitCount) {
  if (!this._isRunningInAllowedChannel() || !user) return false;
  this._saveProfileMetric(user, this.persistenceKeys.profileVisits, visitCount);
  return true;
};
