// Gleichheitsprüfung der Drittanbieter-Lizenztexte: licenses/ und die Tabelle in THIRD_PARTY_NOTICES.md müssen den
// installierten Paketen (npm ci, Electron-Binary) und dem gesperrten produktiven Abhängigkeitsbaum entsprechen.
// Abweichungen behebt: node project/emulator/tools/update-licenses.mjs
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const areaRoot = path.join(__dirname, '..', '..');
const licensesDir = path.join(areaRoot, 'licenses');

test('licenses/ enthält genau die unveränderten Lizenztexte aller ausgelieferten Bestandteile', async () => {
    const { collectComponents, normalize, noticeTable } = await import(pathToFileURL(path.join(areaRoot, 'tools', 'update-licenses.mjs')).href);
    const components = collectComponents(areaRoot);
    const texts = components.flatMap(component => component.texts);
    assert.deepEqual(fs.readdirSync(licensesDir).sort(), texts.map(text => text.target).sort(), 'licenses/ weicht von den ausgelieferten Bestandteilen ab.');
    for (const text of texts) {
        assert.equal(normalize(fs.readFileSync(path.join(licensesDir, text.target), 'utf8')), normalize(fs.readFileSync(text.source, 'utf8')),
            'Lizenztext weicht von der Paketquelle ab: licenses/' + text.target);
    }
    const notices = normalize(fs.readFileSync(path.join(areaRoot, 'THIRD_PARTY_NOTICES.md'), 'utf8'));
    assert.ok(notices.includes(noticeTable(components)), 'Die Lizenztabelle in THIRD_PARTY_NOTICES.md ist nicht aktuell.');
});

test('Die MSI installiert die npm-Lizenztexte aus licenses/', () => {
    const packageWxs = fs.readFileSync(path.join(areaRoot, 'installer', 'Package.wxs'), 'utf8');
    assert.match(packageWxs, /<Files Directory="LICENSEFOLDER" Include="\$\(var\.AreaDir\)licenses\\\*\.txt">/);
});
