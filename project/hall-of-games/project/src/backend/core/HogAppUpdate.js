// Gemeinsamer versionsgesteuerter Updateweg für Chat und Verwaltung.
HOG.core.createAppUpdate = function (beforeUpdate, announcement, options) {
  var DEFAULT_MESSAGE = '🔄 _Hall of Games wird aktualisiert._ Neue Lobbys sind bis zum Neustart gesperrt; offene Lobbys wurden geschlossen.';
  var running = { version: HOG.version, buildNumber: HOG.buildNumber }, checking = false, requested = false, stopping = false;
  options = options || {};
  function allowed(user) { return !!(user && user.isAppManager && user.isAppManager()); }
  function tell(user, text) {
    var bot = KnuddelsServer.getDefaultBotUser ? KnuddelsServer.getDefaultBotUser() : null;
    if (bot && bot.sendPrivateMessage) { bot.sendPrivateMessage(text, [user]); }
  }
  function root() {
    var access = KnuddelsServer.getAppAccess && KnuddelsServer.getAppAccess(), own = access && access.getOwnInstance && access.getOwnInstance();
    return own && own.getRootInstance ? own.getRootInstance() : null;
  }
  function message() { return announcement && announcement.butlerText ? announcement.butlerText() : DEFAULT_MESSAGE; }
  function failure(user, silent, text) { if (!silent) { tell(user, text); } return silent ? { error: text } : false; }
  function request(user, silent) {
    var instance, files, seconds, probe, target, note;
    if (!allowed(user)) { return failure(user, silent, 'Dieser Befehl ist nur für AppManager verfügbar.'); }
    if (checking || requested || stopping) { return failure(user, silent, 'Eine Updateprüfung läuft, ein Update wurde bereits angefordert oder die App wird beendet.'); }
    checking = true;
    try {
      if (typeof running.version !== 'string' || running.version.length > 32 || !/^[1-9][0-9]*\.(0|[1-9][0-9]*)$/.test(running.version) || /\s/.test(running.version) ||
          typeof running.buildNumber !== 'number' || !isFinite(running.buildNumber) || running.buildNumber < 1 || running.buildNumber > 9007199254740991 || Math.floor(running.buildNumber) !== running.buildNumber) { throw new Error('Der laufende Versions-/Buildstand ist unbekannt.'); }
      if (options.isBusy && options.isBusy()) { return failure(user, silent, 'Es laufen noch Partien oder die App wird beendet. Nach deren Abschluss erneut prüfen.'); }
      instance = root();
      if (!instance || !instance.updateAppFiles || !instance.updateApp) { throw new Error('Die RootAppInstance-Update-API ist nicht verfügbar.'); }
      // Der Dateikatalog wird bereits hier erneuert; die Versionssperre kontrolliert den anschließenden Neustart.
      files = instance.updateAppFiles();
      if (!files || typeof files.length !== 'number') { throw new Error('Ungültige Plattform-Dateiliste.'); }
      probe = HOG.core.createReleaseProbe(); target = probe.read();
      if (target.version === running.version) {
        if (!silent) { tell(user, 'App-Version ' + running.version + ' ist unverändert. Kein Update-Neustart; eine höhere Buildnummer allein genügt nicht.'); }
        return silent ? { ok: true, changed: false, files: [] } : true;
      }
      if (target.buildNumber <= running.buildNumber) { throw new Error('Die neue App-Version benötigt eine höhere Buildnummer.'); }
      probe.checkFiles(target);
      if (instance.invalidateClientCache) { instance.invalidateClientCache(); }
      seconds = instance.updateApp(message(), 'HOG-Update auf ' + target.version + ' / Build ' + target.buildNumber + ' angefordert von ' + user.getNick());
      requested = true;
      // Erst eine angenommene Anforderung darf Lobbys schließen oder die Ankündigung veröffentlichen.
      if (beforeUpdate) { beforeUpdate(); }
      note = 'Aktualisierung auf ' + target.version + ' / Build ' + target.buildNumber + ' angefordert' +
        (typeof seconds === 'number' && isFinite(seconds) && seconds >= 0 ? '. Erwartete Wartezeit: etwa ' + seconds + ' Sekunden.' : '.');
      if (!silent) { tell(user, note); }
      return silent ? { ok: true, changed: true, files: files, seconds: seconds, version: target.version, buildNumber: target.buildNumber } : true;
    } catch (error) {
      if (requested) {
        if (!silent) { tell(user, 'Update angefordert; die vorbereitende Rückmeldung konnte nicht vollständig ausgeführt werden.'); }
        return silent ? { ok: true, changed: true, files: files, seconds: seconds, warning: 'Update angefordert; Vorbereitung nicht vollständig.' } : true;
      }
      return failure(user, silent, 'Updateprüfung fehlgeschlagen: ' + String(error && error.message || error).substring(0, 180));
    } finally { checking = false; }
  }
  return { request: request, allowed: allowed, stop: function () { stopping = true; } };
};
