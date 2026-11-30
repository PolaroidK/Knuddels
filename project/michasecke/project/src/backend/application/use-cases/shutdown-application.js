App._shutdownApplication = function() {
  this._syncOnlineProfileAttendance();
  return true;
};
