// Unveränderter Prozessstand; die Zielprobe lädt keine neue Konfiguration.
App._runningRelease = { version: config.version, buildNumber: config.buildNumber, checking: false, requested: false, stopping: false };

App._getRootAppInstance = function() {
  if (!KnuddelsServer.getAppAccess) return null;
  var ownInstance = KnuddelsServer.getAppAccess().getOwnInstance();
  return ownInstance && ownInstance.getRootInstance ? ownInstance.getRootInstance() : ownInstance;
};

App._getRunningAppVersion = function() {
  return this._runningRelease.version;
};
