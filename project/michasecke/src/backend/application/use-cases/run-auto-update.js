App._runAutoUpdateFromAdmin = function(user) {
  if (!this._isMichaseckeAdmin(user)) return { errorScope: 'admin', message: 'Nur berechtigte AppManager dürfen nach Updates suchen.' };
  var result = this._inspectAppUpdates('manual');
  result.eventType = 'autoUpdateStatus'; result.payload = { status: result.status };
  return result;
};
