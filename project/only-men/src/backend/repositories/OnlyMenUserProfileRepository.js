// Zugriff auf das persönliche, persistente Flirtprofil eines Nutzers.
OM.repository.createUserProfileRepository = function() {
    return {
        load: function(user) { return user.getPersistence().getObject(OM.config.profileKey, {}); },
        save: function(user, profile) { user.getPersistence().setObject(OM.config.profileKey, profile); },
        remove: function(user) { user.getPersistence().deleteObject(OM.config.profileKey); }
    };
};
