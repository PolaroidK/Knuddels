// Nimmt vertrauliche Meldungen entgegen und informiert das Channel-Team.
OM.service.createReportService = function(state, interactions, wordFilter, texts) {
    var onChanged = function() {};
    function save(reports) { state.saveReports(reports); onChanged(reports); }
    function reply(session, message) { if (session) { session.sendEvent('reportResult', { message: message }); } }
    function current() {
        var cutoff = new Date().getTime() - OM.config.reportLifetimeMs;
        var reports = state.loadReports();
        if (Object.prototype.toString.call(reports) !== '[object Array]') { reports = []; }
        reports = reports.filter(function(report) {
            if (!report || typeof report.createdAt !== 'number' || !isFinite(report.createdAt) || report.createdAt <= cutoff) { return false; }
            delete report.reporter;
            return true;
        });
        save(reports);
        return reports;
    }
    function notifyTeam(reporter) {
        var rights = KnuddelsServer.getChannel().getChannelConfiguration().getChannelRights();
        var team = rights.getChannelOwners(), online = KnuddelsServer.getChannel().getOnlineUsers(UserType.Human), notified = {}, i, userId;
        for (i = 0; i < online.length; i++) { if (online[i].isAppManager()) { team.push(online[i]); } }
        for (i = 0; i < team.length; i++) {
            userId = team[i].getUserId();
            if (userId !== reporter.getUserId() && !notified[userId] && KnuddelsServer.getUserAccess().mayAccess(userId)) {
                notified[userId] = true;
                team[i].sendPrivateMessage(texts ? texts.render('report', {}) : 'Neue vertrauliche Meldung. Öffne die Verwaltung mit /om.');
            }
        }
    }
    function complete(user, value) {
        var reportId = OM.util.clean(value, 24), reports, i;
        if (!OM.util.mayManageApp(user)) { return { success: false, message: 'Diese Aktion ist nur für AppManager und Channelinhaber.' }; }
        if (!reportId) { return { success: false, message: 'Bitte wähle eine Meldung in der Verwaltung aus.' }; }
        reports = current();
        for (i = 0; i < reports.length; i++) {
            if (reports[i].id !== reportId) { continue; }
            if (reports[i].status === 'Erledigt') { return { success: true, message: 'Diese Meldung ist bereits erledigt.' }; }
            reports[i].status = 'Erledigt'; reports[i].handledAt = new Date().getTime();
            reports[i].handledBy = user.getNick(); reports[i].handledById = user.getUserId();
            try { save(reports); }
            catch (error) { return { success: false, message: 'Die Meldung konnte nicht als erledigt gespeichert werden. Bitte versuche es erneut.' }; }
            return { success: true, message: 'Meldung ' + reportId + ' als erledigt markiert.' };
        }
        return { success: false, message: 'Keine Meldung mit dieser Kennung gefunden.' };
    }
    return {
        current: current,
        save: save,
        setChangeListener: function(listener) { onChanged = listener; },
        submit: function(user, data, session) {
            var subject = OM.util.clean(data.subject, 49), reason = OM.util.clean(data.reason, 501), now = new Date().getTime(), reports, id, suffix = 0;
            if (!subject || !reason) { reply(session, 'Bitte nenne die Person und beschreibe kurz, was passiert ist.'); return; }
            if ((typeof data.subject === 'string' && data.subject.length > 48) || (typeof data.reason === 'string' && data.reason.length > 500)) { reply(session, 'Bitte verwende höchstens 48 Zeichen für die Person und 500 Zeichen für die Beschreibung.'); return; }
            if (now - interactions.reportCooldown(user) < OM.config.reportCooldownMs) { reply(session, 'Du kannst in wenigen Minuten erneut eine Meldung senden.'); return; }
            reports = current();
            id = 'r' + now;
            while (reports.some(function(report) { return report.id === id; })) { suffix += 1; id = 'r' + now + '-' + suffix; }
            reports.push({ id: id, createdAt: now, subject: subject, reason: reason, status: 'Neu' });
            try { save(reports.slice(-100)); }
            catch (error) { reply(session, 'Deine Meldung konnte gerade nicht gespeichert werden. Bitte versuche es erneut.'); return; }
            interactions.setReportCooldown(user, now);
            reply(session, 'Danke. Deine vertrauliche Meldung wurde an das Channel-Team weitergegeben.');
            notifyTeam(user);
        },
        complete: complete
    };
};
