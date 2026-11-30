// Kapselt die dokumentierten Channel-Lifecycle-Hooks.
OM.core.createLifecycle = function(lounge, presence, reports, profiles, eligibility, administrationPanel, retention, publicMessages, welcome, newsletter) {
    function startPublicMessages() { (publicMessages || []).forEach(function(service) { service.start(); }); }
    function stopPublicMessages() { (publicMessages || []).forEach(function(service) { service.stop(); }); }
    function restoreVisibleProfiles() {
        var users = KnuddelsServer.getChannel().getOnlineUsers(UserType.Human), i, user;
        for (i = 0; i < users.length; i++) {
            user = users[i];
            if (eligibility.isAllowed(user)) { presence.update(user, profiles.get(user)); }
        }
    }
    return {
        onAppStart: function() { if (newsletter) { newsletter.recover(); } if (retention) { retention.start(); } else { reports.current(); } startPublicMessages(); restoreVisibleProfiles(); lounge.showBarForOnlineUsers(); },
        onUserJoined: function(user) { if (eligibility.isAllowed(user)) { presence.update(user, profiles.get(user)); lounge.showBar(user); if (welcome) { welcome.greet(user); } } lounge.broadcastProfiles(); },
        onUserLeft: function(user) { presence.remove(user); lounge.forget(user); administrationPanel.forget(user); lounge.broadcastProfiles(); },
        onPublicMessage: function(message) { presence.heartbeat(message.getAuthor()); },
        onPublicActionMessage: function(message) { presence.heartbeat(message.getAuthor()); },
        mayJoinChannel: function(user) {
            if (!eligibility.isAllowed(user)) { return ChannelJoinPermission.denied(eligibility.reason(user)); }
            return ChannelJoinPermission.accepted();
        },
        onPrepareShutdown: function() { if (retention) { retention.stop(); } stopPublicMessages(); },
        onShutdown: function() { if (retention) { retention.stop(); } stopPublicMessages(); }
    };
};
