// Hält ausschließlich sichtbare Anzeigen von aktuell anwesenden Nutzern vor.
OM.service.createPresenceService = function(state) {
    function onlineUsers() {
        var users = KnuddelsServer.getChannel().getOnlineUsers(UserType.Human), byId = {}, i;
        for (i = 0; i < users.length; i++) { byId[users[i].getUserId()] = users[i]; }
        return byId;
    }
    function list(value) { return Object.prototype.toString.call(value) === '[object Array]' ? value : []; }
    function same(left, right) { return JSON.stringify(left) === JSON.stringify(right); }
    function refresh(entry, user, now) {
        var next = {}, key;
        for (key in entry) { if (entry.hasOwnProperty(key)) { next[key] = entry[key]; } }
        next.photoUrl = OM.util.photoUrl(user, next);
        if (!next.updatedAt || now - next.updatedAt >= OM.config.activityRefreshMs) { next.updatedAt = now; }
        return next;
    }
    function current() {
        var now = new Date().getTime(), online = onlineUsers(), stored = list(state.loadPresence()), active = [], i, entry, user;
        for (i = 0; i < stored.length; i++) {
            entry = stored[i]; user = entry && online[entry.userId];
            if (entry && user) { active.push(refresh(entry, user, now)); }
        }
        if (!same(stored, active)) { state.savePresence(active); }
        return active;
    }
    function visibleEntry(user, profile) {
        return {
            userId: user.getUserId(), displayName: profile.displayName,
            about: profile.about, vibe: profile.vibe,
            relationshipStatus: profile.relationshipStatus,
            style: profile.style, status: profile.status,
            tags: profile.tags, ageMin: profile.ageMin, ageMax: profile.ageMax,
            showPhoto: profile.showPhoto === true,
            photoUrl: OM.util.photoUrl(user, profile), updatedAt: new Date().getTime()
        };
    }
    return {
        current: current,
        heartbeat: function(user) {
            var now = new Date().getTime(), stored = list(state.loadPresence()), i, next;
            for (i = 0; i < stored.length; i++) {
                if (stored[i] && stored[i].userId === user.getUserId()) {
                    next = refresh(stored[i], user, now);
                    if (!same(stored[i], next)) { stored[i] = next; state.savePresence(stored); }
                    return;
                }
            }
        },
        update: function(user, profile) {
            var entries = current().filter(function(entry) { return entry.userId !== user.getUserId(); });
            if (profile.status !== 'Nur schauen' && profile.hasAcceptedPrivacy === true) { entries.push(visibleEntry(user, profile)); }
            state.savePresence(entries.slice(-50));
        },
        remove: function(user) {
            var entries = current(), next = entries.filter(function(entry) { return entry.userId !== user.getUserId(); });
            if (!same(entries, next)) { state.savePresence(next); }
        },
        findOnlineUser: function(userId) { return onlineUsers()[userId] || null; },
        findOnlineUserByNick: function(nick) {
            var users = KnuddelsServer.getChannel().getOnlineUsers(UserType.Human), normalized = String(nick || '').toLowerCase(), i;
            for (i = 0; i < users.length; i++) { if (users[i].getNick().toLowerCase() === normalized) { return users[i]; } }
            return null;
        }
    };
};
