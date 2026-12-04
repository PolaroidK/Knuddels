// Verhindert wiederholte Interessensmeldungen für zwölf Stunden.
OM.service.createInterestService = function(presence, interactions, texts) {
    function reply(session, message) { if (session) { session.sendEvent('interestResult', { message: message }); } }
    return {
        show: function(user, data, session) {
            var targetId = Number(data.targetId), entries = presence.current(), target, history, now = new Date().getTime(), i;
            if (!targetId || targetId === user.getUserId()) { reply(session, 'Dieses Profil ist nicht verfügbar.'); return; }
            for (i = 0; i < entries.length; i++) { if (entries[i].userId === targetId) { break; } }
            if (i === entries.length) { reply(session, 'Diese Anzeige ist nicht mehr sichtbar.'); return; }
            target = presence.findOnlineUser(targetId);
            if (!target || !KnuddelsServer.getUserAccess().mayAccess(targetId)) { reply(session, 'Diese Person ist nicht mehr online.'); return; }
            history = interactions.loadInterestHistory(user);
            if (Object.prototype.toString.call(history) !== '[object Array]') { history = []; }
            history = history.filter(function(entry) { return entry && entry.createdAt > now - OM.config.interestCooldownMs; });
            for (i = 0; i < history.length; i++) {
                if (history[i].targetId === targetId) {
                    interactions.saveInterestHistory(user, history);
                    reply(session, 'Du hast dieser Anzeige bereits Interesse gezeigt.');
                    return;
                }
            }
            if (history.filter(function(entry) { return entry.createdAt > now - OM.config.hourlyLimitMs; }).length >= OM.config.interestHourlyLimit) {
                interactions.saveInterestHistory(user, history);
                reply(session, 'Du kannst pro Stunde höchstens ' + OM.config.interestHourlyLimit + ' Interessen zeigen.');
                return;
            }
            history.push({ targetId: targetId, createdAt: now });
            interactions.saveInterestHistory(user, history.slice(-50));
            target.sendPrivateMessage(texts ? texts.render('interest', { Nick: user.getNick() }) : '[OnlyMen] ' + user.getNick() + ' zeigt Interesse an deiner Kontaktanzeige. Sprich die Person gern im Channel an.');
            reply(session, 'Interesse gezeigt – ' + target.getNick() + ' wurde benachrichtigt.');
        }
    };
};
