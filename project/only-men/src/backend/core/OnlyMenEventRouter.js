// Ordnet WebApp-Events den jeweiligen fachlichen Diensten zu.
OM.core.createEventRouter = function(profile, lounge, interest, reports, wordFilter, eligibility, administration, newsletter, welcome) {
    function saveProfile(user, data, session) {
        var result = profile.save(user, data);
        if (result.saved) {
            lounge.broadcastProfiles();
            lounge.updateOwnProfile(user, result.profile);
        }
        if (session) { session.sendEvent('profileSaved', result); }
        return result;
    }
    return function(user, type, data, session) {
        data = data || {};
        if (type === 'onlymen:channel:keepalive') { if (lounge.keepAlive) { lounge.keepAlive(user, session, data); } return; }
        if (administration && administration(user, type, data, session)) { return; }
        if (!eligibility.isAllowed(user)) { return; }
        if (type === 'acceptPrivacy') { profile.acceptPrivacy(user); lounge.broadcastProfiles(); lounge.open(user); }
        else if (!profile.hasAcceptedPrivacy(user)) { lounge.openPrivacyConsent(user); }
        else if (type === 'openLounge') { lounge.open(user); }
        else if (type === 'saveProfile') { saveProfile(user, data, session); }
        else if (type === 'openProfileEditor') { lounge.openProfileEditor(user); }
        else if (type === 'openProfilePreferences') { lounge.openProfilePreferences(user); }
        else if (type === 'saveProfileAndOpenPreferences') { if (saveProfile(user, data, session).saved === true) { lounge.openProfilePreferences(user); } }
        else if (type === 'saveProfileAndOpenEditor') { if (saveProfile(user, data, session).saved === true) { lounge.openProfileEditor(user); } }
        else if (type === 'deleteProfile') {
            data = profile.remove(user);
            if (newsletter) { newsletter.clear(user.getPersistence()); }
            if (welcome) { welcome.clear(user.getPersistence()); }
            lounge.broadcastProfiles();
            if (session) { session.sendEvent('profileDeleted', data); }
        }
        else if (type === 'openInterest') { lounge.openInterest(user, data.targetId); }
        else if (type === 'openReport') { lounge.openReport(user); }
        else if (type === 'openNewsletter') { lounge.openNewsletter(user); }
        else if (type === 'showInterest') { interest.show(user, data, session); }
        else if (type === 'refreshProfiles') { lounge.refreshProfiles(user, session); }
        else if (type === 'submitReport') { reports.submit(user, data, session); }
        else if (newsletter && type === 'refreshNewsletterPreferences') { newsletter.preferences(user, data, session); }
        else if (newsletter && type === 'saveNewsletterPreferences') { newsletter.subscribe(user, data, session); }
    };
};
