// Verwaltet die gleich großen OnlyMen-Overlays und ihre ansichtsspezifischen Updates.
OM.ui.createOverlayLounge = function(profile, presence, eligibility) {
    var contentByUserId = {}, OVERLAY_WIDTH = 560, OVERLAY_HEIGHT = 600;
    var profileTransfer = OM.core.createListTransfer('profilesUpdated', 'profiles');
    function configure(content) {
        var loading = content.getLoadConfiguration();
        content.setResponsive(true);
        loading.setBackgroundColor(Color.fromHexString('#111719'));
        loading.setForegroundColor(Color.fromHexString('#f7f1ef'));
        loading.setText('');
    }
    function remember(user, content, view) {
        var userId = user.getUserId(), previous = contentByUserId[userId];
        content.addCloseListener(function(closedUser, closedContent) {
            var entry = contentByUserId[closedUser.getUserId()];
            if (entry && entry.content === closedContent) { delete contentByUserId[closedUser.getUserId()]; }
        });
        if (previous) { previous.content.replaceWithAppContent(content); } else { user.sendAppContent(content); }
        contentByUserId[userId] = { content: content, user: user, view: view };
    }
    function show(user, path, data, view) {
        var content;
        if (!eligibility.isAllowed(user) || !user.canShowAppViewMode(AppViewMode.Overlay)) { return; }
        content = AppContent.overlayContent(OM.core.htmlFile(path, data), OVERLAY_WIDTH, OVERLAY_HEIGHT);
        configure(content);
        remember(user, content, view || 'other');
    }
    function open(user, silent) {
        if (!eligibility.isAllowed(user)) {
            if (!silent) { user.sendPrivateMessage('[OnlyMen] ' + eligibility.reason(user)); }
            return;
        }
        if (!user.canShowAppViewMode(AppViewMode.Overlay)) {
            user.sendPrivateMessage('[OnlyMen] Die Kontaktlounge kann auf diesem Gerät nicht angezeigt werden.');
            return;
        }
        if (!profile.hasAcceptedPrivacy(user)) { openPrivacyConsent(user); return; }
        show(user, 'only-men.html', { userId: user.getUserId(), profiles: [] }, 'discover');
    }
    function openPrivacyConsent(user) {
        if (!user.canShowAppViewMode(AppViewMode.Overlay)) {
            user.sendPrivateMessage('[OnlyMen] Die Datenschutzeinwilligung kann auf diesem Gerät nicht angezeigt werden.');
            return;
        }
        show(user, 'only-men-consent.html', {});
    }
    function broadcastProfiles() {
        var profiles = presence.current(), userId, entry;
        for (userId in contentByUserId) {
            if (contentByUserId.hasOwnProperty(userId)) {
                entry = contentByUserId[userId];
                if (entry.view === 'discover' && eligibility.isAllowed(entry.user) && profile.hasAcceptedPrivacy(entry.user)) {
                    profileTransfer.send(entry.content, profiles, '');
                }
            }
        }
        return profiles;
    }
    return {
        broadcastProfiles: broadcastProfiles,
        forget: function(user) { delete contentByUserId[user.getUserId()]; },
        forgetById: function(userId) { delete contentByUserId[userId]; },
        refreshProfiles: function(user, session) {
            var entry = contentByUserId[user.getUserId()];
            if (entry && entry.view === 'discover' && profile.hasAcceptedPrivacy(user) && session && session.getAppContent() === entry.content) {
                profileTransfer.send(session, presence.current(), 'Kontaktanzeigen aktualisiert.');
            }
        },
        open: open,
        openPrivacy: openPrivacyConsent,
        openPrivacyConsent: openPrivacyConsent,
        openInterest: function(user, targetId) {
            var entries = presence.current(), targetIdNumber = Number(targetId), i;
            if (!targetIdNumber) { show(user, 'only-men-interest.html', { target: null }); return; }
            if (targetIdNumber === user.getUserId()) { user.sendPrivateMessage('[OnlyMen] Dieses Profil ist nicht verfügbar.'); return; }
            for (i = 0; i < entries.length; i++) { if (entries[i].userId === targetIdNumber) { break; } }
            if (i === entries.length) { user.sendPrivateMessage('[OnlyMen] Diese Anzeige ist nicht mehr sichtbar.'); return; }
            show(user, 'only-men-interest.html', { target: entries[i] });
        },
        openProfileEditor: function(user) {
            if (!user.canShowAppViewMode(AppViewMode.Overlay)) {
                user.sendPrivateMessage('[OnlyMen] Die Anzeigenerstellung kann auf diesem Gerät nicht angezeigt werden.');
                return;
            }
            show(user, 'only-men-profile.html', { profile: profile.get(user) }, 'profile');
        },
        openProfilePreferences: function(user) {
            if (!user.canShowAppViewMode(AppViewMode.Overlay)) {
                user.sendPrivateMessage('[OnlyMen] Die Profileinstellungen können auf diesem Gerät nicht angezeigt werden.');
                return;
            }
            show(user, 'only-men-profile-preferences.html', { profile: profile.get(user) }, 'preferences');
        },
        openReport: function(user) {
            if (!user.canShowAppViewMode(AppViewMode.Overlay)) {
                user.sendPrivateMessage('[OnlyMen] Die Meldung kann auf diesem Gerät nicht angezeigt werden.');
                return;
            }
            show(user, 'only-men-report.html', {});
        },
        openNewsletter: function(user) {
            if (!user.canShowAppViewMode(AppViewMode.Overlay)) { user.sendPrivateMessage('[OnlyMen] Der Newsletter kann auf diesem Gerät nicht angezeigt werden.'); return; }
            show(user, 'only-men-newsletter.html', {}, 'newsletter');
        },
        profiles: presence.current,
        showMoment: function(sender, target, copy) {
            var userId, entry, message = sender.getNick() + ' ' + copy.verb + ' ' + target.getNick() + ' ' + copy.tail;
            for (userId in contentByUserId) {
                if (contentByUserId.hasOwnProperty(userId)) {
                    entry = contentByUserId[userId];
                    if (entry.view === 'discover' && profile.hasAcceptedPrivacy(entry.user)) {
                        try { entry.content.sendEvent('momentShown', { message: message }); }
                        catch (error) { KnuddelsServer.getDefaultLogger().warn('[OnlyMen] Momentansicht konnte nicht aktualisiert werden.'); }
                    }
                }
            }
        },
        updateOwnProfile: function(user, nextProfile) {
            var entry = contentByUserId[user.getUserId()];
            if (!entry || (entry.view !== 'profile' && entry.view !== 'preferences')) { return; }
            try { entry.content.sendEvent('ownProfileUpdated', { profile: nextProfile }); }
            catch (error) { KnuddelsServer.getDefaultLogger().warn('[OnlyMen] Profilansicht konnte nicht aktualisiert werden.'); }
        }
    };
};
