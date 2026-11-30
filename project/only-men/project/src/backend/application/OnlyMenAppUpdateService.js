// Nur eine geänderte App-Version darf den kontrollierten Update-Neustart freigeben.
OM.service.createAppUpdateService = function(texts, newsletter) {
    var runningVersion = OM.version, runningBuild = OM.buildNumber;
    var probe = OM.service.createReleaseProbe(), requested = false, stopping = false, announced = false;
    function reply(user, session, message, accepted) {
        if (session) { session.sendEvent('administrationUpdateResult', { message: message, requested: !!accepted }); }
        else { user.sendPrivateMessage(message); }
    }
    return {
        stop: function() { stopping = true; },
        request: function(user, session) {
            var root, files, target, seconds, announcement;
            if (!OM.util.mayManageApp(user)) {
                reply(user, session, '/update darf nur von AppManagern und Channelinhabern ausgelöst werden.'); return;
            }
            if (stopping || requested) {
                reply(user, session, stopping ? 'Die App wird beendet. Kein weiteres Update angefordert.' : 'Ein Update ist bereits angefordert. Bitte warte auf den Neustart.'); return;
            }
            if (newsletter && newsletter.isSending()) {
                reply(user, session, 'Ein Newsletter wird gerade versendet. Bitte warte bis zum Abschluss, bevor du die App aktualisierst.'); return;
            }
            try {
                root = KnuddelsServer.getAppAccess().getOwnInstance().getRootInstance();
                // Die Plattform stellt die Zielprobe erst über den aktualisierten Dateikatalog bereit.
                files = root.updateAppFiles();
                if (!files || typeof files.length !== 'number') { throw new Error('Dateiliste fehlt.'); }
                target = probe.read();
                if (target.version === runningVersion) {
                    reply(user, session, 'App-Version ' + runningVersion + ' ist unverändert. Kein Neustart angefordert; eine höhere Buildnummer allein genügt nicht.'); return;
                }
                if (target.buildNumber <= runningBuild) { throw new Error('Ziel-Buildnummer muss fortgeführt werden.'); }
                probe.checkFiles(target);
            } catch (error) {
                KnuddelsServer.getDefaultLogger().warn('[OnlyMen] Versions- oder Paketprüfung für /update fehlgeschlagen.');
                reply(user, session, 'Zielversion und vollständiges Updatepaket konnten nicht geprüft werden. Kein Neustart angefordert. Bitte Version, Buildnummer und vollständigen Upload prüfen.'); return;
            }
            try {
                root.invalidateClientCache();
                seconds = root.updateApp(texts ? texts.render('updateRestart', {}) : 'Ein App-Update wird vorbereitet.',
                    'OnlyMen-Update ' + runningVersion + ' / Build ' + runningBuild + ' auf ' + target.version + ' / Build ' + target.buildNumber + ' von ' + user.getNick() + ' angefordert.');
            } catch (error) {
                KnuddelsServer.getDefaultLogger().warn('[OnlyMen] Update-Anforderung fehlgeschlagen.');
                reply(user, session, 'Das Update konnte nicht angefordert werden. Bitte versuche es erneut.'); return;
            }
            requested = true;
            if (texts && seconds > 5 && !announced) {
                announcement = texts.render('updatePrepare', { Sekunden: seconds });
                if (announcement) {
                    try { if (OM.core.reservePublicMessage(new Date().getTime())) { KnuddelsServer.getDefaultBotUser().sendPublicMessage(announcement); announced = true; } }
                    catch (error) { KnuddelsServer.getDefaultLogger().warn('[OnlyMen] Update ist angefordert; Vorankündigung fehlgeschlagen.'); }
                }
            }
            reply(user, session, 'Update auf ' + target.version + ' / Build ' + target.buildNumber + ' angefordert.' +
                (typeof seconds === 'number' && isFinite(seconds) && seconds >= 0 ? ' Geplanter Start in ' + seconds + ' Sekunden.' : ''), true);
        }
    };
};
