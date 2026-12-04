App._startProfileAttendanceMonitor = function() {
  this._stopProfileAttendanceMonitor();
  if (!this._isRunningInAllowedChannel()) return false;
  this._syncOnlineProfileAttendance();
  var self = this;
  this._profileAttendanceTimer = setInterval(function() { self._syncOnlineProfileAttendance(); }, 30000);
  return true;
};

App._stopProfileAttendanceMonitor = function() {
  if (this._profileAttendanceTimer) clearInterval(this._profileAttendanceTimer);
  this._profileAttendanceTimer = null;
};
