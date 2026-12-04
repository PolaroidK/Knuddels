// Zugriff auf die gemeinsamen, channelweiten Anzeigen und Sperrwörter.
OM.repository.createChannelStateRepository = function() {
    var persistence = KnuddelsServer.getPersistence();
    return {
        loadPresence: function() { return persistence.getObject(OM.config.presenceKey, []); },
        savePresence: function(entries) { persistence.setObject(OM.config.presenceKey, entries); },
        loadBlockedWords: function() { return persistence.getObject(OM.config.blockedWordsKey, []); },
        saveBlockedWords: function(words) { persistence.setObject(OM.config.blockedWordsKey, words); }
    };
};
