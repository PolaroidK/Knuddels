// Erstellt die öffentlichen Liebes-, Sympathie- und Willkommensmomente.
OM.service.createMomentService = function(presence, interactions, profiles, momentPublisher) {
    function copy(kind) {
        var variants;
        if (kind === 'liebt') {
            variants = ['gesteht seine Liebe zu', 'schwärmt für', 'hat sich verliebt in'];
            return { label: 'ONLYMEN · LIEBESMOMENT', verb: variants[Math.floor(Math.random() * variants.length)], tail: '.' };
        }
        if (kind === 'mag') {
            variants = ['mag besonders gern', 'ist ganz angetan von', 'hegt Sympathie für'];
            return { label: 'ONLYMEN · SYMPATHIE', verb: variants[Math.floor(Math.random() * variants.length)], tail: '.' };
        }
        variants = ['heißt herzlich willkommen', 'begrüßt herzlich', 'sagt herzlich Hallo zu'];
        return { label: 'ONLYMEN · WILLKOMMEN', verb: variants[Math.floor(Math.random() * variants.length)], tail: '.' };
    }
    function imageUrl(url, width) {
        var match, size = width || OM.config.momentImageWidth;
        if (!url) { return ''; }
        if (url.indexOf('...w_') >= 0) { return url; }
        match = url.match(/^(.*)(\.[a-zA-Z0-9]{2,5})(\?.*)?$/);
        if (!match) { return url; }
        return match[1] + '...w_' + size + '.h_' + size + '.mw_' + size + '.mh_' + size + match[2] + (match[3] || '');
    }
    function image(url, user) {
        var urlWithSize = imageUrl(url);
        return urlWithSize ? '°>' + urlWithSize + '|' + urlWithSize + '<>|/w "' + String(user.getNick()).escapeKCode() + '"<°' : '◌';
    }
    function photoUrl(user, isButler) {
        if (isButler) { return KnuddelsServer.getFullSystemImagePath('james/sm_james-xx.gif'); }
        return profiles.hasAcceptedPrivacy(user) && profiles.get(user).showPhoto === true && user.hasProfilePhoto() ? user.getProfilePhoto(OM.config.momentImageWidth, OM.config.momentImageWidth) : '';
    }
    return {
        show: function(user, params, kind) {
            var targetNick = OM.util.clean(params, 30), now = new Date().getTime(), target, butler, targetIsButler = false, moment, message, recent;
            if (!profiles.hasAcceptedPrivacy(user)) { user.sendPrivateMessage('[OnlyMen] Bitte bestätige zuerst die Datenschutzhinweise.'); return; }
            if (!targetNick) { user.sendPrivateMessage('[OnlyMen] Bitte nutze /' + kind + ' Nickname.'); return; }
            target = presence.findOnlineUserByNick(targetNick);
            if (!target && kind === 'grüßt') {
                butler = KnuddelsServer.getDefaultBotUser();
                if (butler && butler.getNick().toLowerCase() === targetNick.toLowerCase()) { target = butler; targetIsButler = true; }
            }
            if (!target || (!targetIsButler && !KnuddelsServer.getUserAccess().mayAccess(target.getUserId()))) { user.sendPrivateMessage(targetNick + ' ist gerade nicht im Channel.'); return; }
            if (target.getUserId() === user.getUserId()) { user.sendPrivateMessage('[OnlyMen] Wähle bitte eine andere Person.'); return; }
            if (!targetIsButler && (!profiles.hasAcceptedPrivacy(target) || profiles.get(target).allowMoments === false)) { user.sendPrivateMessage('[OnlyMen] Diese Person möchte keine Momente erhalten.'); return; }
            if (now - interactions.momentCooldownFor(user, target) < OM.config.momentCooldownMs) { user.sendPrivateMessage('[OnlyMen] Warte bitte kurz, bevor du dieser Person erneut einen Moment sendest.'); return; }
            recent = interactions.recentMoments(user, now);
            if (recent.length >= OM.config.momentHourlyLimit) { user.sendPrivateMessage('[OnlyMen] Du kannst pro Stunde höchstens ' + OM.config.momentHourlyLimit + ' Momente senden.'); return; }
            if (!momentPublisher.reserve(now)) { user.sendPrivateMessage('[OnlyMen] Gerade werden viele Momente gesendet. Bitte versuche es in wenigen Sekunden erneut.'); return; }
            interactions.setMomentCooldownFor(user, target, now);
            recent.push(now); interactions.saveRecentMoments(user, recent);
            moment = copy(kind);
            message = '°17°°#°°>center<°°#°°[226,160,135]°_' + moment.label + '_°#°' +
                '°19°°[247,241,239]°' + String(user.getNick()).escapeKCode() + ' °[195,66,80]°' + moment.verb + ' °[247,241,239]°' + String(target.getNick()).escapeKCode() + ' °[198,204,205]°' + moment.tail + '°#°' +
                '°>center<°°#°' + image(photoUrl(user, false), user) + '  °>' + imageUrl(KnuddelsServer.getFullImagePath('assets/onlymen-moment-emblem-v3.png'), 160) + '<°  ' + image(photoUrl(target, targetIsButler), target) + '°#°°>left<°°#°';
            momentPublisher.publish(user, target, moment);
            KnuddelsServer.getDefaultBotUser().sendPublicMessage(message);
        }
    };
};
