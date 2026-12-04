const { removePath } = require('../runtime/removePath');
const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const { spawn } = require('child_process');
const WebSocket = require('ws');

(async function() {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'emulator-http-compatibility-'));
    fs.cpSync(path.join(__dirname, 'fixtures', 'compatibility'), directory, { recursive: true });
    const listener = net.createServer(); await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
    const port = listener.address().port; await new Promise(resolve => listener.close(resolve));
    const url = 'http://127.0.0.1:' + port;
    const child = spawn(process.execPath, ['server.js', directory], { cwd: path.join(__dirname, '..'),
        env: { ...process.env, PORT: String(port), LOCALAPPDATA: path.join(directory, 'profile'), EMULATOR_HOST: '127.0.0.1', EMULATOR_NO_BROWSER: '1', EMULATOR_RUNTIME_DATA_ROOT: path.join(directory, 'data') }, stdio: 'ignore' });
    const sockets = [];
    async function connect(instance = 'root') {
        const socket = new WebSocket(url + '/?instance=' + instance); sockets.push(socket); socket.messages = [];
        socket.on('message', data => socket.messages.push(JSON.parse(data)));
        await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
        return socket;
    }
    async function waitFor(socket, predicate) {
        const deadline = Date.now() + 3000;
        while (Date.now() < deadline) {
            const index = socket.messages.findIndex(predicate);
            if (index >= 0) return socket.messages.splice(index, 1)[0];
            await new Promise(resolve => setTimeout(resolve, 10));
        }
        throw new Error('Erwartete Nachricht fehlt.');
    }
    const post = async body => {
        const response = await fetch(url + '/api/test-scenario', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        return { status: response.status, body: await response.json() };
    };
    try {
        const deadline = Date.now() + 10000;
        while (true) {
            try { if ((await fetch(url + '/api/compatibility')).ok) break; } catch (_) {}
            if (Date.now() > deadline) throw new Error('Testserver konnte nicht gestartet werden.');
            await new Promise(resolve => setTimeout(resolve, 30));
        }
        let report = await (await fetch(url + '/api/compatibility')).json();
        assert.equal(report.startupError, null); assert.equal(report.ios.configured, false);
        const rendering = await (await fetch(url + '/emulator/runtime-info')).json();
        const renderingChange = await fetch(url + '/emulator/browser-rendering', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ softwareRendering: !rendering.softwareRendering }) });
        assert.equal(renderingChange.status, 409, 'Ein HTTP-Aufruf darf keinen erfolgreichen Wechsel des echten Browserrenderers vortäuschen.');
        assert.equal((await (await fetch(url + '/emulator/runtime-info')).json()).softwareRendering, rendering.softwareRendering);
        assert.equal((await fetch(url + '/emulator/compatibility.html')).status, 200);
        const alice = await connect();
        alice.send(JSON.stringify({ type: 'join', nick: 'Alice', clientType: 'IOS' }));
        await waitFor(alice, message => message.type === 'userJoined');
        assert(alice.messages.some(message => message.type === 'compatibilityWarning' && message.message.includes('Apple-Entwickler-ID')),
            'Die Ursache der iOS-Sperre muss für den Nutzer sichtbar gemeldet werden.');
        assert.equal(alice.messages.some(message => message.type === 'appContent'), false);
        alice.send(JSON.stringify({ type: 'leave' }));
        const aliceLeft = await waitFor(alice, message => message.type === 'userLeft' && message.nick === 'Alice');
        assert.equal(aliceLeft.users.includes('Alice'), false);
        assert.equal(aliceLeft.usersWithIcons.some(user => user.nick === 'Alice'), false);
        const bob = await connect(); bob.send(JSON.stringify({ type: 'join', nick: 'Bob', clientType: 'Android' }));
        const content = await waitFor(bob, message => message.type === 'appContent');
        assert.equal(content.viewMode, 'Popup'); assert.equal(content.responsive, true);
        bob.send(JSON.stringify({ type: 'clientEvent', sessionId: content.sessionId, eventType: 'ping', eventData: {} }));
        const pong = await waitFor(bob, message => message.type === 'sessionEvent' && message.eventType === 'pong');
        assert.equal(pong.eventData.client, 'Android'); assert.equal(pong.eventData.balance, 100);
        const scenario = await post({ nick: 'Bob', balance: 0, quests: [{ key: 'probe', goal: 2, progress: 0 }], viewModes: ['Popup'] });
        assert.equal(scenario.status, 200);
        bob.send(JSON.stringify({ type: 'clientEvent', sessionId: content.sessionId, eventType: 'pay', eventData: {} }));
        const payment = await waitFor(bob, message => message.type === 'sessionEvent' && message.eventType === 'payment');
        assert.equal(payment.eventData.ok, false, 'Guthabenmangel muss bis ins Frontend gelangen.');
        bob.send(JSON.stringify({ type: 'clientEvent', sessionId: content.sessionId, eventType: 'quest', eventData: {} }));
        const quest = await waitFor(bob, message => message.type === 'sessionEvent' && message.eventType === 'quest'); assert.equal(quest.eventData.open, true);
        assert.equal((await post({ accessibleDomains: ['127.0.0.1'] })).status, 200);
        assert.equal((await post({ nick: 'Unbekannt', balance: 1 })).status, 400);
        const config = Buffer.from(JSON.stringify({ sessionId: content.sessionId, clientType: 'Android', viewMode: 'Popup', pageData: content.pageData })).toString('base64url');
        const html = await (await fetch(url + '/emulator/app-frame?path=index.html&config=' + config)).text();
        assert(html.indexOf('/emulator/compatibility.js') < html.indexOf('/emulator/client-api.js'));
        assert(html.indexOf('/emulator/client-api.js') < html.indexOf("Client.getClientType()"));
        assert.equal(content.loading.text, 'Die Kompatibilitätsprobe lädt…'); assert.equal(content.loading.background, '#eef2ff');
        const copyResponse = await fetch(url + '/api/test-instance', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'copy', channelName: 'Testkopie' }) });
        assert.equal(copyResponse.status, 200); const copy = await copyResponse.json();
        const copySocket = await connect(copy.instanceId); copySocket.send(JSON.stringify({ type: 'join', nick: 'Kopie', clientType: 'Applet' }));
        const copyContent = await waitFor(copySocket, message => message.type === 'appContent');
        assert.equal((await fetch(url + '/app-instances/' + copy.instanceId + '/probe.svg')).status, 200);
        bob.messages = []; copySocket.messages = [];
        bob.send(JSON.stringify({ type: 'publicMessage', message: 'Nur Hauptchannel' }));
        await waitFor(bob, message => message.type === 'publicMessage' && message.message === 'Nur Hauptchannel');
        await new Promise(resolve => setTimeout(resolve, 40));
        assert(!copySocket.messages.some(message => message.message === 'Nur Hauptchannel'), 'Channelkopien dürfen fremde Nachrichten nicht empfangen.');
        copySocket.send(JSON.stringify({ type: 'clientEvent', sessionId: copyContent.sessionId, eventType: 'points', eventData: {} }));
        await waitFor(copySocket, message => message.type === 'sessionEvent' && message.eventType === 'points');
        copySocket.send(JSON.stringify({ type: 'clientEvent', sessionId: copyContent.sessionId, eventType: 'shop', eventData: {} }));
        const purchase = await waitFor(copySocket, message => message.type === 'testPurchase');
        bob.send(JSON.stringify({ type: 'completeTestPurchase', id: purchase.purchase.id, accept: true }));
        await waitFor(bob, message => message.type === 'testPurchaseResult' && !!message.result.error);
        copySocket.send(JSON.stringify({ type: 'completeTestPurchase', id: purchase.purchase.id, accept: true }));
        const bought = await waitFor(copySocket, message => message.type === 'testPurchaseResult'); assert.equal(bought.result.balance, 110);
        const scopedReport = await (await fetch(url + '/api/compatibility?instance=' + copy.instanceId)).json();
        assert(scopedReport.users.some(user => user.nick === 'Kopie')); assert(!scopedReport.users.some(user => user.nick === 'Bob'));
        bob.send(JSON.stringify({ type: 'privateMessage', message: 'Hallo' }));
        await waitFor(bob, message => message.type === 'privateMessage' && message.message.includes('Private Nachricht empfangen'));
        const locked = await post({ nick: 'Bob', profile: { locked: true } }); assert.equal(locked.status, 200);
        await waitFor(bob, message => message.type === 'joinRejected');
        const bobLeft = await waitFor(bob, message => message.type === 'userLeft' && message.nick === 'Bob');
        assert.equal(bobLeft.users.includes('Bob'), false);
        assert.equal(bobLeft.usersWithIcons.some(user => user.nick === 'Bob'), false);
        const deleted = await post({ nick: 'Bob', deleteUser: true }); assert.equal(deleted.status, 200);
        assert.equal(deleted.body.users.some(user => user.nick === 'Bob'), false);
        console.log('HTTP/Verbindung: iOS-Sperre, Events, Ladeanzeige, getrennte Channel, Shop, Sperre und Nutzerlöschung geprüft.');
    } finally {
        sockets.forEach(socket => socket.terminate());
        const exited = new Promise(resolve => child.once('exit', resolve)); child.kill(); await exited;
        assert(path.resolve(directory).startsWith(path.resolve(os.tmpdir()) + path.sep)); removePath(directory, { recursive: true, force: true });
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
