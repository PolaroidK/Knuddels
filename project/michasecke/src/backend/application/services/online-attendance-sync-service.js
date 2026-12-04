App._syncOnlineProfileAttendance = function() {
  if (!this._isRunningInAllowedChannel()) return 0;
  var users = this._getOnlineHumanUsers(), persistedMinutes = 0;
  for (var i = 0; i < users.length; i++) persistedMinutes += this._persistProfileAttendanceMinutes(users[i]);
  return persistedMinutes;
};
