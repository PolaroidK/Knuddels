App._awardProfilePoints = function(user, amount) {
  if (!this._isRunningInAllowedChannel() || !user) return 0;
  var points = this._loadProfileMetric(user, this.persistenceKeys.profilePoints) + Math.max(0, Number(amount) || 0);
  this._saveProfileMetric(user, this.persistenceKeys.profilePoints, points);
  return points;
};
