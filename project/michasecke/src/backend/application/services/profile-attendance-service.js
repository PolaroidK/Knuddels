App._startProfileAttendance = function(user, options) {
  if (!this._isRunningInAllowedChannel() || !user) return false;
  options = options || {};
  var startedAt = this._loadProfileMetric(user, this.persistenceKeys.profileSessionStartedAt);
  if (!startedAt || options.resetSession) this._saveProfileMetric(user, this.persistenceKeys.profileSessionStartedAt, new Date().getTime());
  return true;
};

App._persistProfileAttendanceMinutes = function(user, now) {
  if (!this._isRunningInAllowedChannel() || !user) return 0;
  now = Math.max(0, Number(now) || new Date().getTime());
  var startedAt = this._loadProfileMetric(user, this.persistenceKeys.profileSessionStartedAt);
  if (!startedAt || now <= startedAt) return 0;
  var wholeMinutes = Math.floor((now - startedAt) / 60000);
  if (wholeMinutes <= 0) return 0;
  var minutes = this._loadProfileMetric(user, this.persistenceKeys.profileMinutes) + wholeMinutes;
  this._saveProfileMetric(user, this.persistenceKeys.profileMinutes, minutes);
  this._saveProfileMetric(user, this.persistenceKeys.profileSessionStartedAt, startedAt + wholeMinutes * 60000);
  this._awardProfilePoints(user, wholeMinutes);
  return wholeMinutes;
};

App._finishProfileAttendance = function(user) {
  var wholeMinutes = this._persistProfileAttendanceMinutes(user);
  if (user) this._saveProfileMetric(user, this.persistenceKeys.profileSessionStartedAt, 0);
  return wholeMinutes;
};
