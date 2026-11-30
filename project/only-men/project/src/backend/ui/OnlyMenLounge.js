// Verbindet Headerbar und Overlay-Lounge zur öffentlichen UI-Fassade.
OM.ui.createLounge = function(profile, presence, eligibility) {
    var headerbar = OM.ui.createHeaderbar(profile, eligibility);
    var overlays = OM.ui.createOverlayLounge(profile, presence, eligibility);
    return {
        broadcastProfiles: overlays.broadcastProfiles,
        forget: function(user) { headerbar.forget(user); overlays.forget(user); },
        forgetById: function(userId) { headerbar.forgetById(userId); overlays.forgetById(userId); },
        keepAlive: headerbar.keepAlive,
        refreshProfiles: overlays.refreshProfiles,
        open: overlays.open,
        openPrivacy: overlays.openPrivacy,
        openPrivacyConsent: overlays.openPrivacyConsent,
        openInterest: overlays.openInterest,
        openProfileEditor: overlays.openProfileEditor,
        openProfilePreferences: overlays.openProfilePreferences,
        openReport: overlays.openReport,
        openNewsletter: overlays.openNewsletter,
        profiles: overlays.profiles,
        showBar: headerbar.show,
        showBarForOnlineUsers: headerbar.showForOnlineUsers,
        showMoment: overlays.showMoment,
        updateOwnProfile: overlays.updateOwnProfile
    };
};
