// Speichert ausschließlich die redaktionellen Bottexte und ihre Begrüßungseinstellung.
OM.repository.createBotTextsRepository = function() {
    var persistence = KnuddelsServer.getPersistence(), key = 'onlyMenBotTextsV1';
    return { load: function() { return persistence.getObject(key, {}); }, save: function(value) { persistence.setObject(key, value); } };
};
