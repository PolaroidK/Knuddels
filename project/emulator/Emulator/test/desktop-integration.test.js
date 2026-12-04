const { removePath } = require('../runtime/removePath');
const assert = require('assert/strict');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const WebSocket = require('ws');

const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
async function freePort() {
    const listener = net.createServer();
    await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
    const port = listener.address().port;
    await new Promise(resolve => listener.close(resolve));
    return port;
}
async function until(callback, message, timeout = 18000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
        try { const result = await callback(); if (result) return result; } catch (_) { /* Start oder Navigation noch nicht fertig. */ }
        await delay(80);
    }
    throw new Error(message);
}
async function protocol(url) {
    const socket = new WebSocket(url);
    await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
    let id = 0;
    const pending = new Map();
    socket.on('message', raw => {
        const result = JSON.parse(raw);
        const job = pending.get(result.id);
        if (!job) return;
        pending.delete(result.id);
        clearTimeout(job.timer);
        if (result.error) job.reject(new Error(result.error.message)); else job.resolve(result.result);
    });
    const send = (method, params = {}) => new Promise((resolve, reject) => {
        const key = ++id;
        const timer = setTimeout(() => { pending.delete(key); reject(new Error('Native Prüfung: Zeitüberschreitung bei ' + method)); }, 7000);
        pending.set(key, { resolve, reject, timer });
        socket.send(JSON.stringify({ id: key, method, params }));
    });
    return { send, close() { for (const job of pending.values()) clearTimeout(job.timer); socket.close(); },
        async evaluate(expression) {
            const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
            if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
            return result.result?.value;
        } };
}

async function runDesktopTest(executable = process.env.EMULATOR_TEST_EXECUTABLE) {
    const emulator = path.resolve(__dirname, '..');
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emulator-desktop-test-'));
    const dist = path.join(root, 'Projekt mit Leerzeichen', 'dist');
    const profile = path.join(root, 'profile');
    const port = await freePort(), debugPort = await freePort();
    fs.cpSync(path.join(__dirname, 'fixtures', 'compatibility'), dist, { recursive: true });
    fs.writeFileSync(path.join(dist, 'app.config'), 'appName = Nativeprobe\nappVersion = 3.4\nmultiChannel = true\n');
    // Bewusst am bisherigen Ort (bis 1.1): der Start muss die Daten nach de.solvex.userappemulator übernehmen.
    const userData = path.join(profile, 'KnuddelsEmulator');
    fs.mkdirSync(userData, { recursive: true });
    fs.writeFileSync(path.join(userData, 'registered-apps.json'), JSON.stringify({ apps: [{ name: 'Nativeprobe', alias: 'probe', path: dist, port }] }));
    fs.writeFileSync(path.join(userData, 'desktop-settings.json'), JSON.stringify({ lastApp: 'probe', watchDist: true }));
    const binary = executable || require('electron');
    const args = [...(executable ? [] : [path.join(emulator, 'app', 'main.js')]), `--remote-debugging-port=${debugPort}`];
    const env = { ...process.env, LOCALAPPDATA: profile, EMULATOR_TEST_OFFSCREEN: '1' };
    delete env.ELECTRON_RUN_AS_NODE;
    const child = spawn(binary, args, { env, cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '', cdp, peer;
    child.stdout.on('data', data => { output += data; });
    child.stderr.on('data', data => { output += data; });
    let spawnError;
    child.once('error', error => { spawnError = error; });
    const proof = { nativeDesktop: true, ipc: false, websocket: false, bidirectionalClientEvent: false, atomicSwaps: 0 };
    try {
        const target = await until(async () => {
            if (spawnError) throw spawnError;
            const response = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
            return (await response.json()).find(entry => entry.type === 'page' && entry.url.includes(`127.0.0.1:${port}/emulator/index.html`));
        }, 'Das native Desktop-Fenster wurde nicht bereit.');
        cdp = await protocol(target.webSocketDebuggerUrl);
        await until(() => cdp.evaluate('document.readyState === "complete" && document.getElementById("app-info").textContent.includes("3.4")'), 'Die App-Version wurde nicht unverändert geladen.');
        assert.equal(await cdp.evaluate('document.title'), 'K-UserAppEmulator');
        assert.equal(await cdp.evaluate('window.desktopEmulator.activeApp().then(app => app.alias)'), 'probe');
        assert.deepEqual(await cdp.evaluate('window.desktopEmulator.apps().then(apps => apps.map(app => app.alias))'), ['probe']);
        proof.ipc = true;
        assert(fs.existsSync(path.join(profile, 'de.solvex.userappemulator', 'registered-apps.json')), 'Die bisherigen Daten wurden nicht an den neuen Ort übernommen.');
        assert(!fs.existsSync(userData), 'Der bisherige Datenordner wurde nach der Übernahme nicht entfernt.');
        proof.dataMigration = true;
        for (const [expression, pathname] of [
            ['Array.from(document.querySelectorAll("button")).find(button => button.textContent.includes("Kompatibilität")).click()', '/emulator/compatibility.html'],
            ['document.getElementById("capability-button").click()', '/emulator/capabilities.html']
        ]) {
            await cdp.evaluate(expression);
            const report = await until(async () => (await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json()).find(page => page.url.includes(pathname)), 'Das Diagnosefenster öffnet sich nicht: ' + pathname);
            const reportPage = await protocol(report.webSocketDebuggerUrl);
            try {
                await until(() => reportPage.evaluate('document.readyState === "complete" && document.body.textContent.length > 100'), 'Das Diagnosefenster bleibt leer.');
                await reportPage.send('Page.close');
            } finally { reportPage.close(); }
        }
        proof.diagnosticWindows = 2;
        proof.webgl = await cdp.evaluate(`(() => {
            const canvas = document.createElement('canvas'); canvas.width = canvas.height = 4;
            const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true });
            if (!gl) return { webgl2: false };
            gl.clearColor(0.25, 0.5, 0.75, 1); gl.clear(gl.COLOR_BUFFER_BIT);
            const pixel = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
            return { webgl2: true, pixel: Array.from(pixel), error: gl.getError(), wasm: typeof WebAssembly === 'object' };
        })()`);
        assert(proof.webgl.webgl2 && proof.webgl.wasm, 'WebGL 2 oder WebAssembly fehlen in der nativen Anwendung.');
        assert.equal(proof.webgl.error, 0);
        assert(Math.abs(proof.webgl.pixel[1] - 128) <= 1 && proof.webgl.pixel[3] === 255, 'Der echte WebGL-Zeichen-/Lesetest ist fehlgeschlagen.');
        await cdp.evaluate('document.getElementById("nick-input").value = "NativeEins"; document.getElementById("join-btn").click()');
        await until(() => cdp.evaluate('Array.from(document.querySelectorAll("iframe")).some(frame => frame.contentDocument?.getElementById("result"))'), 'Die App-Ansicht wurde nicht geladen.');
        await cdp.evaluate('Array.from(document.querySelectorAll("iframe")).find(frame => frame.contentDocument?.getElementById("result")).contentDocument.querySelector("button").click()');
        await until(() => cdp.evaluate('Array.from(document.querySelectorAll("iframe")).some(frame => frame.contentDocument?.getElementById("result")?.textContent.includes("pong"))'), 'Frontend und Backend tauschen keine App-Ereignisse aus.');
        proof.bidirectionalClientEvent = true;
        peer = new WebSocket(`ws://127.0.0.1:${port}`);
        await new Promise((resolve, reject) => { peer.once('open', resolve); peer.once('error', reject); });
        peer.send(JSON.stringify({ type: 'join', nick: 'NativeZwei', gender: 'Female', age: 25, clientType: 'Browser' }));
        await until(() => cdp.evaluate('document.getElementById("user-list").textContent.includes("NativeZwei")'), 'Das zweite Testkonto ist nicht im Channel sichtbar.');
        proof.websocket = true;
        await cdp.evaluate('window.__stateWriteSentinel = "bleibt"');
        fs.mkdirSync(path.join(dist, 'data'));
        fs.writeFileSync(path.join(dist, 'data', 'state.json'), '{"synthetic":true}');
        await delay(1500);
        assert.equal(await cdp.evaluate('window.__stateWriteSentinel'), 'bleibt', 'Datenschreibvorgänge dürfen keinen Neustart auslösen.');
        for (const version of ['3.5', '3.6']) {
            const candidate = path.join(root, 'candidate-' + version);
            fs.cpSync(path.join(__dirname, 'fixtures', 'compatibility'), candidate, { recursive: true });
            fs.writeFileSync(path.join(candidate, 'app.config'), `appName = Nativeprobe\nappVersion = ${version}\nmultiChannel = true\n`);
            fs.renameSync(dist, path.join(root, 'retired-' + version));
            fs.renameSync(candidate, dist);
            await until(() => cdp.evaluate(`document.getElementById('app-info')?.textContent.includes('${version}')`), 'Der vollständige dist-Austausch wurde nicht neu geladen: ' + version);
            proof.atomicSwaps++;
        }
        fs.writeFileSync(path.join(dist, 'app.config'), 'appName = Nativeprobe\nappVersion = 3.7\nmultiChannel = true\n');
        await until(() => cdp.evaluate('document.getElementById("app-info")?.textContent.includes("3.7")'), 'Backend-/Konfigurationsänderung wird nicht neu geladen.');
        proof.backendReload = true;
        return proof;
    } finally {
        peer?.close();
        if (cdp) { try { await cdp.send('Page.close'); } catch (_) {} cdp.close(); }
        await until(() => child.exitCode !== null, 'Desktop beendet sich nicht.', 5000).catch(() => child.kill());
        await delay(200);
        if (process.env.EMULATOR_NATIVE_TEST_LOG) fs.writeFileSync(process.env.EMULATOR_NATIVE_TEST_LOG, output);
        assert(path.resolve(root).startsWith(path.resolve(os.tmpdir()) + path.sep));
        removePath(root, { recursive: true, force: true });
    }
}

if (require.main === module) runDesktopTest().then(proof => console.log(JSON.stringify(proof))).catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { runDesktopTest };
