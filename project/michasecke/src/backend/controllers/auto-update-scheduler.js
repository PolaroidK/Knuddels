App._startAutoUpdateMonitor = function() {
  this._stopAutoUpdateMonitor();
  this._logAutoUpdate('info', 'Automatische Updateprüfung ist deaktiviert; Updates werden nur manuell ausgelöst.');
  return false;
};

App._stopAutoUpdateMonitor = function() {
  if (this._autoUpdateStartupTimer) clearTimeout(this._autoUpdateStartupTimer);
  if (this._autoUpdateIntervalTimer) clearInterval(this._autoUpdateIntervalTimer);
  this._autoUpdateStartupTimer = null; this._autoUpdateIntervalTimer = null;
};
