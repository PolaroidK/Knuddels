App.onShutdown = function() {
  this._runningRelease.stopping = true;
  var result = this._shutdownApplication();
  this._stopProfileAttendanceMonitor();
  this._stopAutoUpdateMonitor();
  this._stopPublicMessageDrain();
  return result;
};

App.onPrepareShutdown = function() {
  this._runningRelease.stopping = true;
  this._stopAutoUpdateMonitor();
};
