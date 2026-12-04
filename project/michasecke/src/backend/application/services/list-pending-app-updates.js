App._listPendingAppUpdates = function() {
  if (!this._isRunningInAllowedChannel()) return { error: this.channelRestrictionMessage };
  if (this._runningRelease.checking || this._runningRelease.requested || this._runningRelease.stopping) return { error: 'Eine Prüfung läuft oder ein Neustart ist bereits angefordert.' };
  try {
    var rootInstance = this._getRootAppInstance(), files;
    if (!rootInstance || !rootInstance.updateAppFiles) throw new Error('Die RootAppInstance-Update-API ist nicht verfügbar.');
    files = rootInstance.updateAppFiles() || [];
    if (Object.prototype.toString.call(files) !== '[object Array]') files = [];
    files = files.map(function(name) { return String(name).substring(0, 180); });
    return this._buildUpdateFileReport({ files: files, maxCharacters: 1000 });
  } catch (error) {
    return { error: this._cleanText(error && error.message ? error.message : error, 180) || 'Unbekannter Fehler' };
  }
};
