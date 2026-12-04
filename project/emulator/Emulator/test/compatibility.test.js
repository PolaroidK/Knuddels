const { removePath } = require('../runtime/removePath');
const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { AppRunner } = require('../runtime/appRunner');
const { eventData, jsonCopy, matchesPattern } = require('../runtime/compatibilityPolicy');

(async function() {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'emulator-compatibility-'));
    const makeRunner = config => {
        const runner = new AppRunner(directory, Object.assign({ appName: 'Kompatibilität' }, config), { persistenceRoot: path.join(directory, 'data') });
        runner.vmContext = runner._buildContext();
        runner.setEventHandler({ onLog() {}, onAppContentShow() {}, onAppContentReplace() {}, onAppContentRemove() {}, onSessionEvent() {}, onNicklistIconUpdate() {} });
        return runner;
    };
    const runner = makeRunner();
    let restored;
    try {
        const ctx = runner.vmContext;
        const bot = ctx.KnuddelsServer.getDefaultBotUser();
        runner.userJoin('Alice', 'Female', 25, {}, 'IOS');
        runner.userJoin('Bob', 'Male', 25, {}, 'Browser');
        const alice = runner.onlineUsers.get('Alice'); const bob = runner.onlineUsers.get('Bob');
        const content = ctx.AppContent.popupContent(new ctx.HTMLFile('index.html', { greeting: 'Grüße' }), 480, 720);
        assert.equal(ctx.AppContent.popupContent(new ctx.HTMLFile('index.html')).getWidth(), 300);
        assert.equal(ctx.AppContent.overlayContent(new ctx.HTMLFile('index.html')).getHeight(), 350);
        assert.doesNotThrow(() => ctx.AppContent.overlayContent(new ctx.HTMLFile('index.html'), 20, 20));
        assert.equal(alice.canShowAppViewMode(ctx.AppViewMode.Popup), false, 'iOS muss ohne Entwickler-ID blockieren.');
        assert.equal(alice.sendAppContent(content), null);
        runner.appConfig.appleDeveloperId = 'DEINE_APPLE_ID';
        assert.equal(alice.canSendAppContent(content), false, 'Platzhalter dürfen iOS nicht freischalten.');
        runner.appConfig.appleDeveloperId = 'ABC1234567';
        assert.equal(alice.canSendAppContent(content), true);
        const emitted = [];
        runner.eventHandler.onSessionEvent = (nick, id, type, data) => emitted.push({ nick, id, type, data });
        const closed = [];
        content.addCloseListener((user, old, replacing) => closed.push({ user, old, replacing }));
        const first = alice.sendAppContent(content); const second = bob.sendAppContent(content);
        assert.equal(content.getSessions().length, 2);
        assert.deepEqual(content.getUsers(), [alice, bob]);
        assert.equal(content.isResponsive(), false, 'API-Standard ist feste Skalierung.');
        content.setResponsive(true); assert.equal(content.isResponsive(), true);
        const originalData = { score: 1 }; content.sendEvent('score', originalData); originalData.score = 2;
        assert.deepEqual(emitted.map(item => item.nick), ['Alice', 'Bob']);
        assert(emitted.every(item => item.data.score === 1), 'Event-Daten müssen serialisierte Kopien sein.');
        emitted.length = 0; first.sendEvent('personal', {}); assert.equal(emitted.length, 1);
        const next = ctx.AppContent.overlayContent(new ctx.HTMLFile('next.html', {}), 600, 400);
        content.replaceWithAppContent(next);
        assert.equal(next.getSessions().length, 2);
        assert.equal(first.getAppViewMode(), ctx.AppViewMode.Overlay);
        assert.equal(closed.length, 2); assert(closed.every(item => item.replacing && item.old === content));
        assert.equal(closed[0].user, alice, 'Close-Listener muss User statt Session erhalten.');
        assert.equal(content.getSessions().length, 0);
        let closeCount = 0; next.addCloseListener(() => closeCount++);
        first.remove(); first.remove(); assert.equal(closeCount, 1, 'Schließen muss idempotent sein.');
        assert.throws(() => first.sendEvent('closed', {}), /geschlossen/);
        let received = 0; runner.appInstance = { onEventReceived() { received++; } };
        runner.handleClientEvent('Alice', second._sessionId, 'spoof', {});
        runner.handleClientEvent('Bob', first._sessionId, 'stale', {});
        runner.handleClientEvent('Bob', second._sessionId, 'valid', { value: false });
        runner.handleClientEvent('Bob', second._sessionId, '*', {});
        assert.equal(received, 1, 'Nur die passende aktive Session darf Events senden.');
        runner.handleAppContentClosed('Alice', second._sessionId); assert.equal(next.getSessions().length, 1);
        runner.handleAppContentClosed('Bob', second._sessionId); assert.equal(next.getSessions().length, 0);
        assert.throws(() => eventData('*', {})); assert.doesNotThrow(() => eventData('a*b', {}));
        assert.doesNotThrow(() => eventData('x', 'ä'.repeat(9998)));
        assert.throws(() => eventData('x', 'ä'.repeat(9999)), /10000/);
        assert.equal(eventData('x', false), false);
        assert.throws(() => eventData('x', { fn() {} }), /JSON/);
        const circular = {}; circular.self = circular; assert.throws(() => jsonCopy(circular, 'Test'), /zyklisch/);
        assert.throws(() => new ctx.HTMLFile('../secret.html', {}));
        assert.throws(() => ctx.AppContent.popupContent(new ctx.HTMLFile('index.html'), 1001, 720));
        assert.throws(() => ctx.AppContent.headerbarContent(new ctx.HTMLFile('index.html'), 501));

        const persistence = ctx.KnuddelsServer.getPersistence();
        persistence.setNumber('level1:highscore', 10); persistence.setNumber('level2:highscore', 20);
        assert.deepEqual(persistence.getNumberKeys('level%:highscore'), ['level1:highscore', 'level2:highscore']);
        assert(matchesPattern('a1', 'a_')); assert(!matchesPattern('a12', 'a_')); assert(!matchesPattern('abc', '*'));
        persistence.setString('__proto__', 'sicher'); assert.equal(persistence.getString('__proto__'), 'sicher');
        assert.throws(() => persistence.setString('tooLarge', 'ü'.repeat(102401)), /102.400/);
        assert.throws(() => persistence.setNumber('invalid', Infinity));
        assert.throws(() => persistence.setObject('invalid', { value: undefined }));
        const value = { points: 7 }; persistence.setObject('copy', value); value.points = 9;
        assert.equal(persistence.getObject('copy').points, 7);
        persistence.setString('hasOwnProperty', 'zulässig');
        assert.equal(persistence.getString('hasOwnProperty'), 'zulässig');

        const amount = number => new ctx.KnuddelAmount(number);
        assert.throws(() => amount(1.234)); assert.throws(() => amount(NaN));
        assert.equal(amount(0.29).getKnuddelCents(), 29); assert.equal(runner._createKnuddelAmount(1).negate().asNumber(), -1);
        let success = 0; let errors = 0; const hooks = [];
        runner.appInstance = {
            onBeforeKnuddelReceived(transfer) { hooks.push('before'); transfer.accept(); assert.throws(() => transfer.accept()); },
            onKnuddelReceived(sender, receiver, sum, reason) { hooks.push('received'); assert.equal(reason, 'item-1'); },
            onKnuddelAmountChanged() { hooks.push('balance'); }
        };
        bob.transferKnuddelToApp(amount(12.34), 'Kauf', { transferReason: 'item-1', onSuccess() { success++; }, onError() { errors++; } });
        assert.equal(bob.getKnuddelAmount().asNumber(), 87.66); assert.equal(bot.getKnuddelAmount().asNumber(), 112.34);
        assert.equal(success, 1); assert.equal(errors, 0); assert.deepEqual(hooks, ['before', 'balance', 'balance', 'received']);
        bob.transferKnuddelToApp(amount(100), 'zu viel', { onError() { errors++; } }); assert.equal(errors, 1);
        runner.appInstance.onBeforeKnuddelReceived = transfer => transfer.reject('Testablehnung');
        bob.transferKnuddelToApp(amount(1), 'abgelehnt', { onError() { errors++; } }); assert.equal(errors, 2); assert.equal(bob.getKnuddelAmount().asNumber(), 87.66);
        bot.transferKnuddel(bob, amount(0.34), { onSuccess() { success++; } });
        assert.equal(bob.getKnuddelAmount().asNumber(), 88); assert.equal(success, 2);
        runner.virtualServices.scenario(bob, { balance: 0, quests: [{ key: 'quiz', goal: 2, progress: 0 }], viewModes: ['Popup'] });
        assert.equal(bob.canTransferKnuddelToApp(amount(1)), false);
        assert.equal(bob.canShowAppViewMode(ctx.AppViewMode.Overlay), false);
        const quest = bob.getQuestAccess(); assert.equal(quest.getQuests().length, 1);
        quest.solvedQuest('quiz'); assert.equal(quest.hasQuest('quiz'), true);
        quest.getQuest('quiz').setSolved(); assert.equal(quest.hasQuest('quiz'), false);

        bob.getPersistence().setNumber('points', 30); alice.getPersistence().setNumber('points', 50);
        const entries = ctx.UserPersistenceNumbers.getSortedEntries('points', { ascending: false });
        assert.deepEqual(entries.map(entry => entry.getPosition()), [1, 2]);
        assert.equal(ctx.UserPersistenceNumbers.getRank('points', bob, { count: 1, ascending: false }), 2, 'Die Rangabfrage darf nicht durch count abgeschnitten werden.');
        let ran = 0; runner.appInstance.chatCommands = { hilfe() { ran++; } }; runner.handleChatCommand('Bob', 'HILFE', ''); assert.equal(ran, 1);
        let published = 0; runner.eventHandler.onPublicMessage = () => published++;
        runner._publicMessageTimes = [];
        for (let i = 0; i < 30; i++) bot.sendPublicMessage('Test');
        assert.throws(() => bot.sendPublicMessage('zu viel'), /30/); assert.equal(published, 30);
        const access = ctx.KnuddelsServer.getAppAccess();
        assert.throws(() => new ctx.GlobalAppConfig('invalid-id', 'Test', () => null) && access.registerGlobalApp(new ctx.GlobalAppConfig('invalid-id', 'Test', () => null)), /GlobalApp-ID/);
        const globalConfig = new ctx.GlobalAppConfig('Game', 'Spiel', (user, instance) => {
            assert.equal(instance.getAppConfig().getId(), 'Game'); return ctx.AppContent.globalContent(new ctx.HTMLFile('index.html'));
        });
        globalConfig.setMinAge(30); const global = access.registerGlobalApp(globalConfig); assert.equal(global.openGlobalApp(alice), undefined);
        globalConfig.setMinAge(18); assert(global.openGlobalApp(alice)); assert.equal(global.getActiveSessions().length, 1);
        access.unregisterGlobalApp('Game'); assert.equal(global.getActiveSessions().length, 0);
        ctx.KnuddelsServer.getPaymentAccess().openKnuddelShop(bob);
        assert.equal(runner.virtualServices.state.purchases.length, 1);
        assert.throws(() => ctx.KnuddelsServer.createKnuddelPot(), /nicht unterstützt/);
        assert(runner.getCompatibilityReport().diagnostics.some(item => item.code.startsWith('unsupported:')));

        let timerCalled = false;
        ctx.KnuddelsServer.setTimeout(() => { timerCalled = true; }, 25);
        runner.shutdown(); await new Promise(resolve => setTimeout(resolve, 50)); assert.equal(timerCalled, false);
        restored = makeRunner({ appleDeveloperId: 'ABC1234567' }); restored.userJoin('Bob', 'Male', 25, {}, 'Browser');
        const restoredBob = restored.onlineUsers.get('Bob');
        assert.equal(restoredBob.getKnuddelAmount().asNumber(), 0, 'Testkontostand muss Neustarts überstehen.');
        assert.equal(restoredBob.getPersistence().getNumber('points'), 30);
        assert.equal(restored.vmContext.UserPersistenceNumbers.getSum('points'), 80, 'Sammelabfragen müssen Offline-Daten nach einem Neustart berücksichtigen.');
        assert.equal(restoredBob.canShowAppViewMode(restored.vmContext.AppViewMode.Overlay), false, 'Vorgegebene Ansichten müssen Neustarts überstehen.');
        assert.equal(restored.virtualServices.state.quests[restoredBob.getUserId()].quiz.progress, 2);
        let deletedId; restored.appInstance = { onUserDeleted(id, store) { deletedId = id; assert.equal(store.getNumber('points'), 30); } };
        restored.deleteTestUser('Bob'); assert.equal(deletedId, restoredBob.getUserId());
        assert.equal(fs.existsSync(path.join(restored.persistenceDir, 'user_' + deletedId + '.json')), false);
        assert.equal(restored.vmContext.KnuddelsServer.getUserAccess().isUserDeleted(deletedId), true);
        restored.userJoin('Bob', 'Male', 25, {}, 'Browser'); assert.notEqual(restored.onlineUsers.get('Bob').getUserId(), deletedId);
        console.log('Kompatibilität: iOS, Sessions, Limits, Persistenz, Konten, Quests, globale Apps und Lebenszyklus geprüft.');
    } finally {
        runner.shutdown(); if (restored) restored.shutdown();
        const target = path.resolve(directory);
        assert(target.startsWith(path.resolve(os.tmpdir()) + path.sep)); removePath(target, { recursive: true, force: true });
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
