// Newsletter-Abos bleiben persönlich; Vorlagen und eine begrenzte Versandhistorie sind appweit.
OM.repository.createNewsletterRepository = function() {
    var persistence = KnuddelsServer.getPersistence(), key = 'onlyMenNewsletterV1', subscriptionKey = 'onlyMenNewsletterSubscriptionV1';
    return {
        load: function() { return persistence.getObject(key, { drafts: {}, history: [] }); },
        save: function(value) { persistence.setObject(key, value); },
        subscription: function(user) { return user.getPersistence().getObject(subscriptionKey, { topics: [] }); },
        subscribe: function(user, topics) { if (!topics.length) { user.getPersistence().deleteObject(subscriptionKey); } else { user.getPersistence().setObject(subscriptionKey, { topics: topics, updatedAt: new Date().getTime() }); } },
        clear: function(userPersistence) { userPersistence.deleteObject(subscriptionKey); }
    };
};
