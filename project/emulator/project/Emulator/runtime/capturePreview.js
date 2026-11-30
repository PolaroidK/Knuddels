const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const net = require('net');
const { spawn } = require('child_process');

const temporary = process.env.EMULATOR_PREVIEW_ROOT;
if (!temporary) throw new Error('Vorschau über npm run capture:preview starten.');
app.setPath('userData', path.join(temporary, 'electron-profile'));
app.disableHardwareAcceleration();
let server, window;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(probe, message) {
    for (let i = 0; i < 150; i++) { if (await probe()) return; await delay(100); }
    throw new Error(message);
}
app.whenReady().then(async () => {
    const listener = net.createServer();
    await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
    const port = listener.address().port;
    await new Promise(resolve => listener.close(resolve));
    const dist = path.join(temporary, 'Beispielprojekt', 'dist');
    fs.cpSync(path.resolve(__dirname, '../test/fixtures/compatibility'), dist, { recursive: true });
    fs.writeFileSync(path.join(dist, 'app.config'), 'appName = Beispielchannel\nappVersion = 1.0\nbotNick = BeispielBot\n');
    server = spawn(process.execPath, [path.resolve(__dirname, '../server.js'), dist], {
        env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', PORT: String(port), LOCALAPPDATA: temporary,
            EMULATOR_RUNTIME_DATA_ROOT: path.join(temporary, 'daten'), EMULATOR_REPORTS_DIR: path.join(temporary, 'berichte'),
            EMULATOR_SOFTWARE_GL: '1', EMULATOR_HOST: '127.0.0.1' }, windowsHide: true, stdio: 'ignore',
    });
    const url = `http://127.0.0.1:${port}/emulator/index.html`;
    await until(async () => { try { return (await fetch(url)).ok; } catch { return false; } }, 'Vorschauserver startet nicht.');
    window = new BrowserWindow({ show: false, width: 1440, height: 1000, webPreferences: {
        offscreen: true, contextIsolation: true, nodeIntegration: false,
    } });
    await window.loadURL(url);
    await until(() => window.webContents.executeJavaScript('document.getElementById("join-btn") && !document.getElementById("join-btn").disabled'), 'Beitritt wird nicht bereit.');
    await window.webContents.executeJavaScript('document.getElementById("nick-input").value = "BeispielGast"; document.querySelectorAll("#role-controls input, #age-verified-checkbox").forEach(box => { box.checked = false; }); document.getElementById("join-btn").click()');
    await until(() => window.webContents.executeJavaScript('Array.from(document.querySelectorAll("iframe")).some(frame => frame.contentDocument?.getElementById("result"))'), 'Die echte Fixture-App-Ansicht fehlt.');
    await window.webContents.executeJavaScript('Array.from(document.querySelectorAll("iframe")).find(frame => frame.contentDocument?.getElementById("result")).contentDocument.querySelector("button").click()');
    await until(() => window.webContents.executeJavaScript('Array.from(document.querySelectorAll("iframe")).some(frame => frame.contentDocument?.getElementById("result")?.textContent.includes("pong"))'), 'Die Vorschau bestätigt keinen Client-/Server-Austausch.');
    await delay(400);
    const output = path.resolve(__dirname, '../../docs/screenshots/k-userapp-emulator-beispielchannel.png');
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, (await window.webContents.capturePage()).toPNG());
    console.log('Echte Offscreen-Vorschau mit synthetischem Konto und bestätigtem Client-/Server-Ereignis: ' + output);
}).catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
    window?.destroy();
    if (server && server.exitCode === null) {
        const stopped = new Promise(resolve => server.once('exit', resolve));
        server.kill(); await stopped;
    }
    // Chromium gibt sein Profil erst beim Prozessende frei. Der Elternprozess
    // übernimmt die Papierkorbbereinigung nach dem beendeten Aufnahmeprozess.
    app.exit(process.exitCode || 0);
});
