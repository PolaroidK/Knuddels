// Entfernt strukturierte Nutzerbezüge ohne erneuten Zugriff auf den gelöschten Account.
OM.service.createAccountDeletionService = function(state, reports, interactions, lounge, administrationPanel, welcome, newsletter) {
    return {
        remove: function(userId, userPersistence) {
            var id = Number(userId), entries = state.loadPresence(), records = reports.current(), changed = false;
            if (Object.prototype.toString.call(entries) !== '[object Array]') { entries = []; }
            state.savePresence(entries.filter(function(entry) { return entry && Number(entry.userId) !== id; }));
            records.forEach(function(report) {
                if (Number(report.handledById) === id) { delete report.handledBy; delete report.handledById; changed = true; }
            });
            if (changed) { reports.save(records); }
            userPersistence.deleteObject(OM.config.profileKey);
            interactions.clearPersistence(userPersistence);
            if (welcome) { welcome.clear(userPersistence); }
            if (newsletter) { newsletter.clear(userPersistence); }
            KnuddelsServer.getUserAccess().eachAccessibleUser(function(user) {
                if (user.getUserId() !== id) { interactions.removeTargetReference(user, id); }
            });
            lounge.forgetById(id); administrationPanel.forgetById(id); lounge.broadcastProfiles();
        }
    };
};
