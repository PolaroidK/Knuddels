// Persönliche Cooldowns und die Interest-Historie bleiben beim jeweiligen Nutzer.
OM.repository.createUserInteractionRepository = function() {
    function clearPersistence(persistence) {
        persistence.deleteObject(OM.config.interestKey);
        persistence.deleteObject(OM.config.momentPairCooldownKey);
        persistence.deleteObject(OM.config.momentHistoryKey);
        persistence.deleteNumber(OM.config.reportCooldownKey);
    }
    return {
        clearPersistence: clearPersistence,
        removeTargetReference: function(user, userId) {
            var persistence = user.getPersistence(), history = persistence.getObject(OM.config.interestKey, []);
            var pairs = persistence.getObject(OM.config.momentPairCooldownKey, {}), next;
            if (Object.prototype.toString.call(history) === '[object Array]') {
                next = history.filter(function(entry) { return entry && Number(entry.targetId) !== userId; });
                if (next.length !== history.length) { persistence.setObject(OM.config.interestKey, next); }
            }
            if (pairs && Object.prototype.hasOwnProperty.call(pairs, String(userId))) {
                delete pairs[String(userId)]; persistence.setObject(OM.config.momentPairCooldownKey, pairs);
            }
        },
        loadInterestHistory: function(user) { return user.getPersistence().getObject(OM.config.interestKey, []); },
        saveInterestHistory: function(user, history) { user.getPersistence().setObject(OM.config.interestKey, history); },
        reportCooldown: function(user) { return user.getPersistence().getNumber(OM.config.reportCooldownKey, 0); },
        setReportCooldown: function(user, time) { user.getPersistence().setNumber(OM.config.reportCooldownKey, time); },
        recentMoments: function(user, now) {
            var history = user.getPersistence().getObject(OM.config.momentHistoryKey, []);
            if (Object.prototype.toString.call(history) !== '[object Array]') { history = []; }
            return history.filter(function(time) { return Number(time) > now - OM.config.hourlyLimitMs; });
        },
        saveRecentMoments: function(user, history) { user.getPersistence().setObject(OM.config.momentHistoryKey, history); },
        momentCooldownFor: function(user, target) {
            var values = user.getPersistence().getObject(OM.config.momentPairCooldownKey, {});
            return Number(values[String(target.getUserId())] || 0);
        },
        setMomentCooldownFor: function(user, target, time) {
            var values = user.getPersistence().getObject(OM.config.momentPairCooldownKey, {}), key, targetKey = String(target.getUserId());
            for (key in values) { if (values.hasOwnProperty(key) && time - Number(values[key]) >= OM.config.momentCooldownMs) { delete values[key]; } }
            values[targetKey] = time;
            user.getPersistence().setObject(OM.config.momentPairCooldownKey, values);
        },
        clear: function(user) {
            clearPersistence(user.getPersistence());
        }
    };
};
