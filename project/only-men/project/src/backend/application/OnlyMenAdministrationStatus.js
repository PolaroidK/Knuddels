// Stellt ausschließlich zusammengefasste Betriebsinformationen bereit.
OM.service.createAdministrationStatus = function(presence, wordFilter, reports) {
    return {
        send: function(user, session) {
            if (!OM.util.mayManageApp(user)) { return; }
            session.sendEvent('administrationStatus', {
                version: OM.version, online: KnuddelsServer.getChannel().getOnlineUsers(UserType.Human).length,
                profiles: presence.current().length, words: wordFilter.current().length,
                reports: reports.current().filter(function(entry) { return entry.status !== 'Erledigt'; }).length
            });
        }
    };
};
