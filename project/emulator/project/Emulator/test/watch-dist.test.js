const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { watchDist } = require('../runtime/watchDist');
const { removePath } = require('../runtime/removePath');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(probe) {
    for (let i = 0; i < 100; i++) { if (probe()) return; await delay(20); }
    throw new Error('Ordnerbeobachtung hat eine Änderung nach vollständigem Austausch verloren.');
}
(async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emulator-watch-dist-'));
    const dist = path.join(root, 'dist');
    fs.mkdirSync(dist);
    let changes = 0;
    const watcher = watchDist(dist, () => changes++);
    try {
        for (const version of ['1.1', '1.2']) {
            const candidate = path.join(root, 'candidate-' + version);
            fs.mkdirSync(candidate);
            fs.writeFileSync(path.join(candidate, 'app.config'), 'appVersion = ' + version);
            let before = changes;
            fs.renameSync(dist, path.join(root, 'retired-' + version));
            fs.renameSync(candidate, dist);
            await until(() => changes > before);
            await delay(100);
            before = changes;
            fs.writeFileSync(path.join(dist, 'app.config'), 'appVersion = ' + version + '\ndescription = neue Datei');
            await until(() => changes > before);
        }
        await delay(100);
        const before = changes;
        fs.mkdirSync(path.join(dist, 'data'));
        fs.writeFileSync(path.join(dist, 'data', 'synthetic.json'), '{}');
        await delay(150);
        assert.equal(changes, before, 'Persönliche Datenschreibvorgänge dürfen keinen App-Neustart anfordern.');
        console.log('Ordnerbeobachtung: zwei vollständige Austausche, sofort folgende Dateiänderungen und ignorierte Daten geprüft.');
    } finally { watcher.close(); removePath(root); }
})().catch(error => { console.error(error); process.exitCode = 1; });
