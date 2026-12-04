/* Öffentliche Begrüßung beim echten Channelbeitritt. */
MischWerkModules.attachUserGreetings = function (runtime) {
    'use strict';
    var present = {};

    function profileLink(user, display, fallback) {
        try {
            var link = user.getProfileLink(display);
            if (link !== null && link !== undefined) {
                link = String(link);
                if (link && link.length <= 6000) { return link; }
            }
        } catch (error) { /* Eine defekte optionale Verlinkung verhindert keine Begrüßung. */ }
        return fallback;
    }

    function photo(user) {
        try {
            if (!user.hasProfilePhoto()) { return ''; }
            var url = String(user.getProfilePhoto(24, 24));
            // Nur die vom Server gelieferte Bildadresse in genau einen KCode-Bildtag einsetzen.
            if (url.length > 2000 || !/^https?:\/\/[^/?#\s]+(?:[/?#][^\s]*)?$/.test(url) || /[\s°<>|\\]/.test(url)) { return ''; }
            // displayText ist Text: Bild-Steuerzeichen dürfen nicht durch die Profilfunktion laufen.
            // Nur das native Profilziel übernehmen, dann einen eigenständigen Bildtag bilden.
            var nativeLink = profileLink(user, 'Profil öffnen', '');
            var target = /^°>[^°<>|]*\|((?:\\[^\r\n]|[^\\°<>\r\n])+)<°$/.exec(nativeLink);
            return ' °>' + url + (target ? '<>--<>|' + target[1] : '') + '<°';
        } catch (error) { return ''; }
    }

    function message(user) {
        var nick = runtime.nick(user).escapeKCode();
        // Auch der Linktrenner muss im Anzeigetext wörtlich bleiben, ohne doppelt zu maskieren.
        var label = nick.replace(/(\\*)\|/g, function (match, slashes) {
            return slashes + (slashes.length % 2 ? '' : '\\') + '|';
        });
        // Fester fetter Schriftschnitt statt eigener Bold-Umschaltung um den nativen Nicklink.
        // Vollständiger Formatreset vor dem zweiten Satz; Goldton und Größe danach zurücksetzen.
        var link = profileLink(user, label, nick), image = photo(user);
        var original = '°>{font}RobotoBold<°°16°°[230,199,123]°Willkommen bei Radio MischWerk, ' + link +
            '.§°r° Viel Spaß beim Zuhören.' + image;
        var rendered = runtime.renderBotTemplate('greeting', original, {nick:link});
        return rendered === null || rendered === original ? rendered : rendered + image;
    }

    runtime.initializeUserGreetings = function () {
        // Bereits anwesende Menschen beim Appstart nur merken, niemals nachträglich begrüßen.
        try {
            KnuddelsServer.getChannel().getOnlineUsers(UserType.Human).forEach(function (user) {
                present[runtime.userId(user)] = true;
            });
        } catch (error) { runtime.warn('USER_GREETING'); }
    };

    runtime.greetUser = function (user) {
        if (runtime.shuttingDown) { return; }
        try {
            if (!runtime.online(user) || user.getUserType() !== UserType.Human) { return; }
            var userId = runtime.userId(user);
            if (present[userId]) { return; }
            // Vor dem Versand merken: auch bei ungewissem Botfehler nicht erneut senden.
            present[userId] = true;
            runtime.sendPrivateJoinTexts(user);
            try { var greeting = message(user); if (greeting !== null) { KnuddelsServer.getDefaultBotUser().sendPublicMessage(greeting); } }
            catch (publicError) { runtime.warn('USER_GREETING'); }
        } catch (error) { runtime.warn('USER_GREETING'); }
    };

    runtime.forgetUserGreeting = function (userId) { delete present[runtime.numericUserId(userId)]; };
    runtime.clearUserGreetings = function () { present = {}; };
};
