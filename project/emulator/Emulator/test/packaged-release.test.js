const { removePath } = require('../runtime/removePath');
const assert = require('assert');
const fs = require('fs');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const emulatorRoot = path.join(__dirname, '..');
const { desktopBuildPaths } = require('../runtime/buildDesktop');
const packagedApp = process.env.EMULATOR_PACKAGED_ROOT || path.join(desktopBuildPaths(emulatorRoot).output, 'win-unpacked', 'resources', 'app');
const packagedServer = path.join(packagedApp, 'server.js');
const runtimeDataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'knuddels-emulator-release-data-'));
const exampleApp = path.join(runtimeDataRoot, 'Projekt mit Leerzeichen', 'dist');

// Die von electron-builder mitgelieferten Electron-Lizenztexte entsprechen licenses/ (Zeilenenden normalisiert).
const packagedProgram = path.join(packagedApp, '..', '..');
for (const [packaged, licenseFile] of [['LICENSE.electron.txt', 'electron-LICENSE.txt'], ['LICENSES.chromium.html', 'electron-LICENSES.chromium.html']]) {
    const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
    assert.strictEqual(read(path.join(packagedProgram, packaged)), read(path.join(emulatorRoot, '..', 'licenses', licenseFile)), packaged + ' weicht von licenses/' + licenseFile + ' ab.');
}

function freePort() {
    return new Promise(function(resolve) {
        const listener = net.createServer();
        listener.listen(0, '127.0.0.1', function() {
            const port = listener.address().port;
            listener.close(function() { resolve(port); });
        });
    });
}

function request(port, pathname) {
    return new Promise(function(resolve, reject) {
        http.get({ hostname: '127.0.0.1', port: port, path: pathname }, function(response) {
            let content = '';
            response.setEncoding('utf8');
            response.on('data', function(chunk) { content += chunk; });
            response.on('end', function() { resolve({ statusCode: response.statusCode, contentType: response.headers['content-type'] || '', body: content }); });
        }).on('error', reject);
    });
}

function waitForServer(port, deadline) {
    return new Promise(function(resolve, reject) {
        function attempt() {
            request(port, '/emulator/runtime-info').then(function(response) {
                if (response.statusCode === 200) return resolve();
                retry();
            }, retry);
        }
        function retry() {
            if (Date.now() >= deadline) return reject(new Error('Gepackter Emulator-Server hat nicht geantwortet.'));
            setTimeout(attempt, 80);
        }
        attempt();
    });
}

function findFrontendFile(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        const fullPath = path.join(directory, entry.name);
        if (entry.isDirectory()) {
            const nested = findFrontendFile(fullPath);
            if (nested) return nested;
        } else if (entry.isFile() && entry.name.endsWith('.html')) {
            return fullPath;
        }
    }
    return null;
}

(async function() {
    assert(fs.existsSync(packagedServer), 'Zuerst npm run build ausführen: Der gepackte Server fehlt.');
    for (const dependency of ['picomatch', 'tinyglobby', 'fdir', 'node-gyp', '@electron/rebuild',
        'electron-builder', 'app-builder-lib', 'dmg-builder', 'electron-builder-squirrel-windows']) {
        assert(!fs.existsSync(path.join(packagedApp, 'node_modules', dependency)),
            'Buildwerkzeuge dürfen nicht ausgeliefert werden: ' + dependency);
    }
    for (const filename of ['compatibilityRuntime.js', 'localAppCluster.js', 'persistenceQueries.js', 'toplistRuntime.js',
        'localPayments.js', 'virtualServices.js', 'userScenarios.js', 'diceRuntime.js', 'globalApps.js', 'stringExtensions.js',
        'watchDist.js', 'runtimePaths.js', 'emulatorApps.js']) {
        assert.deepStrictEqual(fs.readFileSync(path.join(packagedApp, 'runtime', filename)), fs.readFileSync(path.join(__dirname, '..', 'runtime', filename)),
            'Der Release enthält einen veralteten Laufzeitbaustein: ' + filename);
    }
    assert.deepStrictEqual(fs.readFileSync(path.join(packagedApp, 'app', 'main.js')),
        fs.readFileSync(path.join(emulatorRoot, 'app', 'main.js')), 'Die Desktop-EXE muss den aktuellen Neustartablauf enthalten.');
    fs.cpSync(path.join(__dirname, 'fixtures', 'compatibility'), exampleApp, { recursive: true });
    const frontendFile = findFrontendFile(path.join(exampleApp, 'www'));
    assert(frontendFile, 'Die Beispiel-App enthält keine Frontend-HTML-Datei.');
    const frontendUrl = '/app/' + path.relative(path.join(exampleApp, 'www'), frontendFile).replace(/\\/g, '/');
    const port = await freePort();
    const server = spawn(process.execPath, [packagedServer, exampleApp], {
        cwd: runtimeDataRoot,
        env: Object.assign({}, process.env, {
            PORT: String(port), EMULATOR_HOST: '127.0.0.1', EMULATOR_NO_BROWSER: '1',
            EMULATOR_SOFTWARE_GL: '1', EMULATOR_APP_PROFILE: 'release-smoketest',
            EMULATOR_RUNTIME_DATA_ROOT: path.join(runtimeDataRoot, 'data'),
            LOCALAPPDATA: path.join(runtimeDataRoot, 'profile'),
            EMULATOR_REPORTS_DIR: path.join(runtimeDataRoot, 'reports')
        }),
        stdio: 'ignore'
    });
    try {
        await waitForServer(port, Date.now() + 10000);
        assert(fs.readdirSync(path.join(runtimeDataRoot, 'data')).length > 0, 'Der gepackte Emulator muss Laufzeitdaten im gewählten Profil anlegen.');
        const runtimeInfo = await request(port, '/emulator/runtime-info');
        assert.strictEqual(JSON.parse(runtimeInfo.body).softwareRendering, true, 'Der gepackte Server übernimmt EMULATOR_SOFTWARE_GL nicht.');
        const requiredFiles = [
            ['/emulator/capabilities.html', 'text/html'],
            ['/emulator/capability-profiles.json', 'application/json'],
            ['/emulator/compatibility.html', 'text/html'],
            ['/emulator/compatibility.js', 'javascript'],
            ['/emulator/compatibility-report.js', 'javascript'],
            ['/emulator/compatibility-coverage.json', 'application/json'],
            ['/emulator/kcode.js', 'javascript'],
            ['/api/compatibility', 'application/json'],
            ['/emulator/vendor/three/build/three.module.js', 'javascript'],
            ['/emulator/vendor/three/examples/jsm/loaders/GLTFLoader.js', 'javascript'],
            ['/emulator/vendor/three/examples/jsm/libs/meshopt_decoder.module.js', 'javascript'],
            [frontendUrl, 'text/html']
        ];
        for (const [pathname, expectedType] of requiredFiles) {
            const response = await request(port, pathname);
            assert.strictEqual(response.statusCode, 200, 'Fehlt im Release: ' + pathname);
            assert(response.contentType.includes(expectedType), 'Falscher MIME-Typ im Release für ' + pathname + ': ' + response.contentType);
        }
        const compatibility = JSON.parse((await request(port, '/api/compatibility')).body);
        assert.strictEqual(compatibility.startupError, null, 'Die gepackte App muss mit der Kompatibilitätsprüfung starten.');
        assert.strictEqual(compatibility.coverage.length, 15, 'Der Release muss die vollständige Themenübersicht enthalten.');
        assert(Array.isArray(compatibility.instances) && compatibility.instances.length === 1, 'Die lokale Instanzverwaltung fehlt im Release.');
        assert(Array.isArray(compatibility.products), 'Der Testshop fehlt im Release.');
        console.log('Packaged release smoke test passed.');
    } finally {
        const stopped = new Promise(resolve => {
            if (server.exitCode !== null || server.signalCode !== null) resolve();
            else server.once('exit', resolve);
        });
        server.kill();
        await stopped;
        assert(path.resolve(runtimeDataRoot).startsWith(path.resolve(os.tmpdir()) + path.sep));
        removePath(runtimeDataRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    }
})().catch(function(error) { console.error(error); process.exit(1); });
