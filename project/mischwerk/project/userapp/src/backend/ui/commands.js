/* Gemeinsamer Chat-Einstieg; bestehende Fachaktionen und Rechte bleiben zuständig. */
MischWerkModules.attachChatCommands = function (runtime) {
    'use strict';
    function overview(user) {
        var lines = ['MischWerk ist dauerhaft in deiner Appleiste geöffnet.'];
        if (runtime.canUseAdministration(user)) { lines.push('/mw admin – Anzeige, Lauftext, Bot-Texte und Verbindung verwalten.'); }
        lines.push('Sendeplan und Wunschbox findest du in der Appleiste. Hilfe: /mw.');
        return lines.join(' ');
    }
    runtime.chatCommand = function (user, params) {
        try {
            if (!runtime.online(user)) { throw runtime.failure('Bitte verwende /mw im MischWerk-Channel.'); }
            runtime.load();
            if (runtime.shuttingDown) { var notice = runtime.renderBotTemplate('restart', 'MischWerk wird gerade neu gestartet. Bitte versuche es gleich erneut.'); if (notice !== null) { user.sendPrivateMessage(notice); } return; }
            var value = String(params || '').replace(/^\s+|\s+$/g, '');
            var match = /^(\S+)(?:\s+([\s\S]*))?$/.exec(value);
            var name = match ? match[1].toLowerCase() : '', argument = match && match[2] || '';
            var option = argument.toLowerCase();
            if ((!name || name === 'hilfe') && !argument) { user.sendPrivateMessage(overview(user)); return; }
            if (name === 'bot' && /^[a-z0-9_-]{1,32}$/.test(option) && user.getUserType() === UserType.Human) { runtime.runPrivateBotCommand(user, option); return; }
            if (name === 'admin' && !argument) { runtime.administrationCommand(user, 'admin'); return; }
            throw runtime.failure('Diesen Aufruf gibt es nicht. Deine Befehle findest du mit /mw.');
        } catch (error) {
            if (!error.publicMessage) { runtime.warn('CHAT_COMMAND'); }
            user.sendPrivateMessage(error.publicMessage || 'Der Befehl konnte gerade nicht ausgeführt werden. Bitte erneut versuchen.');
        }
    };
};
