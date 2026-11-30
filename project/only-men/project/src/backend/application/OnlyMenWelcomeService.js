// Begrüßt aktive Teilnehmer öffentlich, höchstens alle sechs Stunden und mit 30 Sekunden Abstand.
OM.service.createWelcomeService = function(texts, profiles, eligibility) {
    var key = 'onlyMenWelcomeLastAtV1', lastPublicKey = 'onlyMenWelcomePublicAtV1', persistence = KnuddelsServer.getPersistence();
    function berlinHour(now) {
        var year = new Date(now).getUTCFullYear(), march = new Date(Date.UTC(year, 2, 31)), october = new Date(Date.UTC(year, 9, 31));
        var start = Date.UTC(year, 2, 31 - march.getUTCDay(), 1), end = Date.UTC(year, 9, 31 - october.getUTCDay(), 1);
        return new Date(now + (now >= start && now < end ? 2 : 1) * 3600000).getUTCHours();
    }
    return {
        greet: function(user) {
            var now = new Date().getTime(), hour, kind, message;
            if (!KnuddelsServer.getAppAccess().getOwnInstance().isRootInstance() || !texts.greetingsEnabled() || !eligibility.isAllowed(user) || !profiles.hasAcceptedPrivacy(user)) { return; }
            if (profiles.get(user).allowMoments === false) { return; }
            if (user.getUserType && user.getUserType() !== UserType.Human) { return; }
            if (now - user.getPersistence().getNumber(key, 0) < 6 * 3600000 || now - persistence.getNumber(lastPublicKey, 0) < 30000) { return; }
            hour = berlinHour(now); kind = hour >= 5 && hour < 11 ? 'morning' : hour >= 11 && hour < 18 ? 'day' : hour >= 18 && hour < 23 ? 'evening' : 'night';
            message = texts.render(kind, { Nick: user.getNick() }); if (!message) { return; }
            try {
                if (!OM.core.reservePublicMessage(now)) { return; }
                user.getPersistence().setNumber(key, now); persistence.setNumber(lastPublicKey, now);
                KnuddelsServer.getDefaultBotUser().sendPublicMessage(message);
            } catch (error) { KnuddelsServer.getDefaultLogger().warn('[OnlyMen] Begrüßung konnte nicht gesendet werden: ' + error); }
        },
        clear: function(userPersistence) { userPersistence.deleteNumber(key); }
    };
};
