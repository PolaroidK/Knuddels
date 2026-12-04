// Kapselt die Einwilligungspruefung vor OnlyMen-Aktionen und oeffentlichen Nachrichten.
OM.service.createParticipationService = function(profiles, eligibility, requestConsent) {
    function requireConsent(user, action) {
        if (!profiles.hasAcceptedPrivacy(user)) { requestConsent(user); return false; }
        action();
        return true;
    }
    return {
        runWhenActive: requireConsent,
        mayShowPublicMessage: function(next) {
            return function(message) {
                var author = message.getAuthor();
                if (author && author.getUserType && author.getUserType() === UserType.Human && eligibility.isAllowed(author) && !profiles.hasAcceptedPrivacy(author)) {
                    requestConsent(author);
                    return false;
                }
                return next(message);
            };
        }
    };
};
