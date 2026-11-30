var sharedContent;
var App = {
    onAppStart: function() {
        sharedContent = AppContent.popupContent(new HTMLFile('index.html', { title: 'Kompatibilitätsprobe' }), 480, 600);
        sharedContent.setResponsive(true);
        sharedContent.getLoadConfiguration().setText('Die Kompatibilitätsprobe lädt…');
        sharedContent.getLoadConfiguration().setBackgroundColor(Color.fromHexString('#eef2ff'));
        KnuddelsServer.getToplistAccess().createOrUpdateToplist('points', 'Punkte', { ascending: false });
    },
    onUserJoined: function(user) {
        if (user.canSendAppContent(sharedContent)) user.sendAppContent(sharedContent);
    },
    onBeforeKnuddelReceived: function(transfer) { transfer.accept(); },
    onPrivateMessage: function(message) { message.sendReply('Private Nachricht empfangen: ' + message.getText()); },
    onPublicEventMessage: function(message) { KnuddelsServer.getDefaultBotUser().sendPublicMessage('Öffentliches Ereignis: ' + message.getText()); },
    onEventReceived: function(user, type, data, session) {
        if (type === 'ping') session.sendEvent('pong', { nick: user.getNick(), client: String(user.getClientType()), balance: user.getKnuddelAmount().asNumber() });
        if (type === 'broadcast') sharedContent.sendEvent('broadcast', { nick: user.getNick() });
        if (type === 'pay') user.transferKnuddelToApp(new KnuddelAmount(1), 'Testkauf', {
            onSuccess: function() { session.sendEvent('payment', { ok: true, balance: user.getKnuddelAmount().asNumber() }); },
            onError: function(message) { session.sendEvent('payment', { ok: false, message: message }); }
        });
        if (type === 'quest') {
            user.getQuestAccess().solvedQuest('probe');
            session.sendEvent('quest', { open: user.getQuestAccess().hasQuest('probe') });
        }
        if (type === 'points') { user.getPersistence().addNumber('points', 10); session.sendEvent('points', { points: user.getPersistence().getNumber('points') }); }
        if (type === 'shop') KnuddelsServer.getPaymentAccess().startKnuddelPurchase(user, 'test-10', { customMessage: 'Testkauf aus der Kompatibilitätsprobe' });
        if (type === 'kcode') KnuddelsServer.getDefaultBotUser().sendPublicMessage('°>{button}Öffnen||call|/open||color|blue<° °>/app/probe.svg|/app/probe.svg<>|/open<° °>{table}300<°°>{tr}<°°>{tc}150<°Spalte eins°>{tc}150<°Spalte zwei');
    },
    chatCommands: {}
};
KnuddelsServer.require('commands.js');
