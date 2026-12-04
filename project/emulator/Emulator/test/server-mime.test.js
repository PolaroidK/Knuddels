const { removePath } = require('../runtime/removePath');
const assert = require('assert');
const fs = require('fs');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

function freePort() {
    return new Promise(function(resolve) {
        const listener = net.createServer();
        listener.listen(0, '127.0.0.1', function() { const port = listener.address().port; listener.close(function() { resolve(port); }); });
    });
}
function request(port, asset) {
    return new Promise(function(resolve, reject) {
        http.get({ hostname: '127.0.0.1', port: port, path: '/app/' + asset }, function(response) {
            response.resume(); response.on('end', function() { resolve(response.headers['content-type']); });
        }).on('error', reject);
    });
}
function postCapabilityReport(port, report) {
    return new Promise(function(resolve, reject) {
        const body = JSON.stringify(report);
        const request = http.request({
            hostname: '127.0.0.1', port: port, path: '/emulator/capability-report', method: 'POST',
            headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) }
        }, function(response) {
            response.resume(); response.on('end', function() { resolve(response.statusCode); });
        });
        request.on('error', reject);
        request.end(body);
    });
}
function waitForServer(port, deadline) {
    return new Promise(function(resolve, reject) {
        function attempt() {
            http.get({ hostname: '127.0.0.1', port: port, path: '/emulator/runtime-info' }, function(response) {
                response.resume(); if (response.statusCode === 200) return resolve(); retry();
            }).on('error', retry);
        }
        function retry() { if (Date.now() > deadline) return reject(new Error('Testserver nicht erreichbar.')); setTimeout(attempt, 80); }
        attempt();
    });
}

(async function() {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'emulator-mime-test-'));
    const reportDir = path.join(tempDir, 'saved-reports');
    const port = await freePort();
    const www = path.join(tempDir, 'www');
    fs.mkdirSync(www);
    fs.writeFileSync(path.join(tempDir, 'main.js'), 'var App = { onAppStart: function() {} };');
    ['asset.glb', 'asset.gltf', 'asset.wasm', 'asset.webp', 'asset.png', 'asset.json', 'asset.wav'].forEach(function(file) { fs.writeFileSync(path.join(www, file), 'test'); });
    const server = spawn(process.execPath, ['server.js', tempDir], {
        cwd: path.join(__dirname, '..'), env: Object.assign({}, process.env, { PORT: String(port), LOCALAPPDATA: path.join(tempDir, 'profile'), EMULATOR_RUNTIME_DATA_ROOT: path.join(tempDir, 'data'), EMULATOR_HOST: '127.0.0.1', EMULATOR_NO_BROWSER: '1', EMULATOR_SOFTWARE_GL: '1', EMULATOR_REPORTS_DIR: reportDir }), stdio: 'ignore'
    });
    try {
        await waitForServer(port, Date.now() + 10000);
        const expected = { 'asset.glb': 'model/gltf-binary', 'asset.gltf': 'model/gltf+json', 'asset.wasm': 'application/wasm', 'asset.webp': 'image/webp', 'asset.png': 'image/png', 'asset.json': 'application/json', 'asset.wav': 'audio/wav' };
        for (const asset of Object.keys(expected)) assert((await request(port, asset)).startsWith(expected[asset]), asset + ' hat den falschen MIME-Typ.');
        assert.strictEqual(await postCapabilityReport(port, { profile: 'desktop', checks: { fetch: 'available' } }), 200, 'Der Fähigkeitsbericht muss gespeichert werden.');
        assert(fs.existsSync(path.join(reportDir, 'latest-capability-report.json')), 'Berichte müssen im konfigurierten, beschreibbaren Ordner gespeichert werden.');
        console.log('Server MIME tests passed.');
    } finally {
        const stopped = new Promise(resolve => server.exitCode !== null ? resolve() : server.once('exit', resolve));
        server.kill();
        await stopped;
        removePath(tempDir, { recursive: true, force: true });
    }
})().catch(function(error) { console.error(error); process.exit(1); });
