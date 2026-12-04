App._runMichaseckeUpdateCommand = function(user, params) {
  var result, report;
  if (!this._mayRunMichaseckeUpdate(user)) return { privateMessage: 'Diesen Befehl dürfen nur MCMs sowie Michaderbeste und Chip und Chap verwenden.' };
  if (String(params || '').trim() === '?') {
    report = this._listPendingAppUpdates();
    if (report.error) return { privateMessage: 'Updateprüfung fehlgeschlagen: ' + report.error };
    return { privateMessage: report.count ? 'Es liegen ' + report.label + ' vor.' : 'Keine geänderten Dateien vorhanden.' };
  }
  result = this._inspectAppUpdates('command');
  result.privateMessage = result.status && result.status.message ? result.status.message : 'Die Updateprüfung wurde gestartet.';
  return result;
};
