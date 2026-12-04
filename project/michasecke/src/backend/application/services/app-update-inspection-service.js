App._inspectAppUpdates = function(reason) {
  if (!this._isRunningInAllowedChannel()) return { status: { enabled: false, state: 'blocked', message: this.channelRestrictionMessage, changedFiles: [], scheduledInSeconds: 0 } };
  var state = this._runningRelease;
  if (state.checking || state.requested || state.stopping) return { status: { state: 'busy', message: 'Eine Prüfung läuft, ein Update wurde bereits angefordert oder die App wird beendet.' } };
  state.checking = true; this._autoUpdateInProgress = true;
  var now = new Date().getTime(), rootInstance, files, target, probe, report, seconds;
  try {
    if (typeof state.version !== 'string' || state.version.length > 32 || !/^[1-9][0-9]*\.(0|[1-9][0-9]*)$/.test(state.version) || /\s/.test(state.version) ||
        typeof state.buildNumber !== 'number' || !isFinite(state.buildNumber) || state.buildNumber < 1 || state.buildNumber > 9007199254740991 || Math.floor(state.buildNumber) !== state.buildNumber) throw new Error('Der laufende Versions-/Buildstand ist unbekannt.');
    rootInstance = this._getRootAppInstance();
    if (!rootInstance || !rootInstance.updateAppFiles || !rootInstance.updateApp) throw new Error('Die RootAppInstance-Update-API ist nicht verfügbar.');
    // Der Katalog ändert sich hier bereits; die folgende Sperre kontrolliert den Neustart.
    files = rootInstance.updateAppFiles();
    if (!files || typeof files.length !== 'number') throw new Error('Die Plattform-Dateiliste ist ungültig.');
    files = Array.prototype.map.call(files, function(name) { return String(name).substring(0, 180); });
    probe = this._releaseProbe(); target = probe.read();
    if (target.version === state.version) return { status: this._finishUpdateCheck({ state: 'upToDate', message: 'App-Version ' + state.version + ' ist unverändert. Kein Update-Neustart; eine höhere Buildnummer allein genügt nicht.', lastCheckedAt: now, changedFiles: files, scheduledInSeconds: 0, reason: this._cleanText(reason, 20) }) };
    if (target.buildNumber <= state.buildNumber) throw new Error('Die neue App-Version benötigt eine höhere Buildnummer.');
    probe.checkFiles(target);
    report = this._buildUpdateFileReport({ files: files, maxCharacters: 1500 });
    if (rootInstance.invalidateClientCache) rootInstance.invalidateClientCache();
    seconds = rootInstance.updateApp('🔄 Michasecke startet jetzt mit der Aktualisierung neu und ist gleich wieder da.', 'Update auf ' + target.version + ' / Build ' + target.buildNumber + ': ' + report.label + ' (' + report.details + ')');
    state.requested = true;
    return {
      status: this._finishUpdateCheck({ state: 'scheduled', message: 'Update auf ' + target.version + ' / Build ' + target.buildNumber + ' angefordert.', lastCheckedAt: now, changedFiles: report.names, changedFileCount: report.count, scheduledInSeconds: Math.max(0, Number(seconds) || 0), reason: this._cleanText(reason, 20) }),
      publicMessage: '🔄 Michasecke: Das geprüfte Update wurde angefordert; die App ist gleich wieder da.',
      technicalLog: { level: 'info', message: 'Update auf ' + target.version + ' / Build ' + target.buildNumber + ' angefordert: ' + report.label + '.' }
    };
  } catch (error) {
    var message = this._cleanText(error && error.message ? error.message : error, 180) || 'Unbekannter Fehler';
    if (state.requested) return { status: { state: 'scheduled', message: 'Update angefordert; der Prüfstatus konnte nicht gespeichert werden.' }, technicalLog: { level: 'error', message: message } };
    return {
      status: this._finishUpdateCheck({ state: 'error', message: 'Updateprüfung fehlgeschlagen: ' + message, lastCheckedAt: now, changedFiles: [], scheduledInSeconds: 0, reason: this._cleanText(reason, 20) }),
      technicalLog: { level: 'error', message: message }
    };
  } finally { state.checking = false; this._autoUpdateInProgress = false; }
};
