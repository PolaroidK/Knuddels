// Kapselt die getrennte Persistenz von Partnerwerbung und allgemeinen Botnachrichten.
OM.repository.createPublicMessagesRepository = function(kind) {
    var persistence = KnuddelsServer.getPersistence();
    var key = kind === 'partners' ? 'onlyMenPartnerAdvertisingV1' : 'onlyMenBotAnnouncementsV1';
    return {
        load: function() { return persistence.getObject(key, null); },
        save: function(value) { persistence.setObject(key, value); }
    };
};
