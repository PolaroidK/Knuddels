/* Bot-Texte: privater ES5-Speicher, Smileyimport und ein Versandtimer auf der virtuellen Uhr. Keine echte Nachricht. */
(function () {
    var previousPersistence = KnuddelsServer.getPersistence, previousBot = KnuddelsServer.getDefaultBotUser;
    var data = {}, messages = [], failWrite = false, failSend = false, attempts = 0;
    var smileyReplies = [], smileyOwner = { getUserType:function () { return UserType.Human; },
        sendPrivateMessage:function (text) { smileyReplies.push(text); } };
    KnuddelsServer.getPersistence = function () { return {
        getObjectKeys: function () { return Object.keys(data); },
        deleteObject: function (key) { delete data[key]; },
        getObject:function (key, fallback) { return data[key] ? copy(data[key]) : fallback; },
        setObject:function (key, value) { if (failWrite) { throw new Error('private'); } data[key] = copy(value); }
    }; };
    KnuddelsServer.getDefaultBotUser = function () { return { sendPublicMessage:function (message) {
        attempts += 1; if (failSend) { throw new Error('private'); } messages.push(message);
    } }; };
    function advanceMinutes(minutes) { advance(minutes * 60000); }
    function create() {
        var runtime = MischWerkModules.createRuntime({});
        runtime.now = function () { return testClock; };
        runtime.warn = function () {};
        runtime.isChannelOwner = function (user) { return user === 'owner'; };
        runtime.canAdminister = function (user) { return user === 'owner' || user === smileyOwner; };
        runtime.canUseAdministration = runtime.canAdminister;
        MischWerkModules.attachChannelTextFormat(runtime);
        MischWerkModules.attachChannelTextStorage(runtime);
        MischWerkModules.attachChannelTextSmileys(runtime);
        MischWerkModules.attachChannelTextScheduler(runtime);
        return runtime;
    }
    function configure(runtime, interval, enabled) {
        var state = runtime.readChannelTexts(), valid = runtime.validateChannelTexts({ enabled:enabled, interval:interval, texts:['°Erster°', '', 'Zweiter'] });
        state.enabled = valid.enabled; state.interval = valid.interval; state.texts = valid.texts; state.textEnabled = valid.textEnabled; state.primaryEnabled = valid.primaryEnabled; state.alternatives = valid.alternatives;
        state.revision += 1; state.cursor = 0; state.nextAt = enabled ? testClock + interval * 60000 : 0;
        runtime.storeChannelTexts(state); runtime.restartChannelTexts();
    }
    try {
        [20, 30, 40, 50].forEach(function (interval) {
            data = {}; messages = []; timers = [];
            var runtime = create(); runtime.startChannelTexts();
            check(!runtime.readChannelTexts().enabled && timers.length === 0, 'Bot-Texte anfangs aus');
            check(runtime.channelTextsView('listener') === null, 'Bot-Texte privat');
            configure(runtime, interval, true);
            var old = timers[0].callback;
            runtime.startChannelTexts(); check(timers.length === 1, 'Nur ein Timer nach doppeltem Start');
            advanceMinutes(interval - 1); check(messages.length === 0, 'Kein vorzeitiger Versand');
            advanceMinutes(1); check(messages[0] === '\\°Erster\\°', 'Klartext nach gewähltem Abstand');
            advanceMinutes(interval); check(messages[1] === 'Zweiter', 'Leere Felder übersprungen');
            runtime.stopChannelTexts(); old(); check(timers.length === 0, 'Alten Rückruf nach Stopp abgewiesen');
            var restarted = create(); restarted.startChannelTexts();
            advanceMinutes(interval); check(messages.length === 3 && messages[2] === '\\°Erster\\°', 'Reihenfolge über Neustart');
            configure(restarted, interval, false); advanceMinutes(500);
            check(messages.length === 3 && timers.length === 0, 'Ausgeschaltet bleibt aus');
        });
        data = {}; messages = []; timers = [];
        var runtime = create(); runtime.startChannelTexts(); configure(runtime, 20, true);
        failWrite = true; advanceMinutes(20); check(messages.length === 0, 'Bei Speicherfehler keine Ausgabe');
        failWrite = false; failSend = true; var before = attempts;
        advanceMinutes(19); check(attempts === before, 'Keine schnelle Wiederholung');
        advanceMinutes(1); check(attempts === before + 1, 'Sendeversuch nach vollem Abstand');
        failSend = false; advanceMinutes(20); check(messages[0] === 'Zweiter', 'Unsicherer Text wird nicht sofort wiederholt');
        testClock += 500 * 60000; advanceMinutes(0);
        check(messages.length === 2, 'Verspätete Ausführung sendet genau eine Nachricht');
        advanceMinutes(19); check(messages.length === 2, 'Danach volles Intervall ohne Nachholserie');
        runtime.stopChannelTexts();
        var rejected = 0;
        [{enabled:true,interval:25,texts:['x']}, {enabled:true,interval:20,texts:['']},
            {enabled:true,interval:20,texts:[new Array(302).join('x')]}].forEach(function (invalid) {
            try { runtime.validateChannelTexts(invalid); } catch (error) { rejected += 1; }
        });
        check(rejected === 3, 'Intervalle, leere Aktivierung und Länge in Rhino validiert');
        data = {}; messages = []; timers = [];
        var smileyRuntime = create(), code = ':(nosmoking-happy-y):', image = '°>sm_fixture_nosmoking.gif<°';
        smileyRuntime.startChannelTexts(); configure(smileyRuntime, 20, true);
        var state = smileyRuntime.readChannelTexts(), due = state.nextAt;
        state.texts = ['Rauchen bitte vor der Tür. ' + code]; state.textEnabled = [true]; state.primaryEnabled = [true]; state.alternatives = [[]]; state.cursor = 0;
        smileyRuntime.storeChannelTexts(state);
        smileyRuntime.receiveChannelSmiley({ getAuthor:function () { return smileyOwner; },
            getRawText:function () { return new String('smiley ' + code); },
            getText:function () { return new String('smiley ' + image.replace('<°', '<>--<>|/tb-show sid~smileyClick:21178<°')); } });
        check(smileyRuntime.readChannelTexts().smileys[0].image === image, 'Native Smiley-Grafik ohne Tauschbörsenlink übernommen');
        check(smileyRuntime.readChannelTexts().nextAt === due && messages.length === 0, 'Smileyimport erhält Termin ohne öffentliche Nachricht');
        smileyRuntime.stopChannelTexts(); smileyRuntime = create(); smileyRuntime.startChannelTexts();
        advanceMinutes(20);
        check(messages[0] === 'Rauchen bitte vor der Tür. ' + image, 'Smiley über Neustart in Rhino ersetzt');
        check(smileyRuntime.formatChannelText('_Text_ :(unbekannt):', []) === '\\_Text\\_ :(unbekannt):', 'Unbekannte Smileys und Klartext erhalten');
        check(smileyRuntime.channelSmileyImage('°>https://example.org/sm.gif<°') === null, 'Fremdes Bild abgewiesen');
        check(smileyRuntime.channelSmileyImage('°>sm_test.gif|/update<°') === null, 'Befehlslink abgewiesen');
        check(smileyRuntime.channelSmileyImage('°>https://apps10.knuddels.biz/kimg/smileys/ft_freetext_happy_y.gif<°') !== null, 'Dokumentiertes Knuddels-Bild erlaubt');
        check(smileyRuntime.nativeChannelSmileyImage('°r°smiley ' + image + '°r°') === image, 'Native Formatierung um Keyword und Bild erkannt');
        check(smileyRuntime.nativeChannelSmileyImage('_' + image.replace('<°', '<>|/tb-show sid~smileyClick:21178<°') + '_') === image, 'Nativer Bild-Linktrenner und Fettschrift erkannt');
        check(smileyRuntime.channelSmileyImage('°>smileys/sm_fixture.gif<°') !== null, 'Relativer nativer Bildunterordner erlaubt');
        var reportedPath = 'sm_abo_24-03_nosmoking_yellow_happy...b.w_35.h_39.mx_1.pw_33.ph_39.gif';
        var reportedMessage = '°>' + reportedPath + '<>--<>|/tb-show sid~smileyClick:21178<°';
        check(reportedMessage.length === 111, 'Länge entspricht dem nativen Diagnosescreenshot');
        check(smileyRuntime.nativeChannelSmileyImage(reportedMessage) === '°>' + reportedPath + '<°', 'Native Punkte und Bildmodifikatoren exakt erhalten');
        check(smileyRuntime.channelSmileyImage('°>smileys/../sm_test.gif<°') === null &&
            smileyRuntime.channelSmileyImage('°>https://chat.knuddels.de/pics/../sm_test.gif<°') === null, 'Echte relative und absolute Pfadwechsel weiter gesperrt');
        smileyRuntime.receiveChannelSmiley({ getAuthor:function () { return smileyOwner; },
            getRawText:function () { return 'smiley ' + code; }, getText:function () { return 'smiley ' + reportedMessage; } });
        check(smileyRuntime.readChannelTexts().smileys[0].image === '°>' + reportedPath + '<°', 'Gemeldeter nativer Bildcode dauerhaft übernommen');
        check(smileyRuntime.formatChannelText(code, smileyRuntime.readChannelTexts().smileys) === '°>' + reportedPath + '<°', 'Gemeldeter Smiley unverändert zum Versand formatiert');
        smileyRuntime.receiveChannelSmiley({ getAuthor:function () { return smileyOwner; },
            getRawText:function () { return 'smiley ' + code; }, getText:function () { return 'smiley ' + code; } });
        check(smileyReplies[smileyReplies.length - 1].indexOf('Empfangen') !== -1 &&
            smileyReplies[smileyReplies.length - 1].indexOf('eigenen aktiven') === -1, 'Unbekanntes natives Format ohne Besitzbehauptung privat erklärt');
        check(!JSON.stringify(smileyRuntime.channelTextsView('owner')).match(/sm_fixture/), 'Grafikzuordnung bleibt privat im Speicher');
        smileyRuntime.stopChannelTexts();
        data = {}; timers = []; smileyReplies = [];
        var privateRuntime = create();
        privateRuntime.userId = function () { return 42; };
        privateRuntime.nick = function () { return '$&Gast'; };
        MischWerkModules.attachPrivateBotTexts(privateRuntime);
        MischWerkModules.attachBotTemplates(privateRuntime);
        privateRuntime.changePrivateBotTexts(smileyOwner, {expectedRevision:0, texts:[{id:'join',enabled:true,trigger:'join',
            variants:[{enabled:false,text:'Nicht senden'}, {enabled:true,text:'Hallo {nick}'}, {enabled:false,text:'Auch nicht'}]}]});
        privateRuntime.sendPrivateJoinTexts(smileyOwner);
        check(smileyReplies[0] === 'Hallo $&Gast', 'Aktive private Variante ersetzt Nick wörtlich');
        var editable = privateRuntime.botTemplatesView().rows.map(function (row) {
            return {id:row.id,enabled:row.enabled,variants:row.variants};
        });
        editable[0].variants = [{enabled:false,text:'Nicht senden'}, {enabled:true,text:'Guten Tag {nick}'}];
        privateRuntime.changeBotTemplates(smileyOwner, {expectedRevision:0, rows:editable});
        check(privateRuntime.renderBotTemplate('greeting','Standard',{nick:'Gast'}) === 'Guten Tag Gast', 'Aktive Vorlagenvariante verwendet Platzhalter');
        editable[0].enabled = false; privateRuntime.changeBotTemplates(smileyOwner, {expectedRevision:1, rows:editable});
        check(privateRuntime.renderBotTemplate('greeting','Standard',{nick:'Gast'}) === null, 'Deaktivierte Vorlage bleibt still');
    } finally {
        KnuddelsServer.getPersistence = previousPersistence; KnuddelsServer.getDefaultBotUser = previousBot;
        timers = [];
    }
}());
