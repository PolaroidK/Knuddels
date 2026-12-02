const { removePath } = require('../runtime/removePath');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { scanSource, pruefeRhinoKompatibilitaet } = require('../runtime/rhinoPruefung');

const source = [
    'class Example {', '  field = 1;', '}', 'const a = value?.name ?? "unbekannt";',
    'async function load() { await Promise.resolve(); }', 'const html = tag`Hallo`;',
    'const copy = { ...data };', 'const amount = 1n;', 'Object.entries(copy);', '[1].includes(1);', '"7".padStart(2);'
].join('\n');
const rules = new Set(scanSource(source).map(function(entry) { return entry.rule; }));
['class-field', 'optional-chaining', 'nullish-coalescing', 'async-await', 'tagged-template', 'object-spread', 'bigint', 'object-entries', 'array-includes', 'string-padding', 'promise'].forEach(function(rule) {
    assert(rules.has(rule), 'Warnung fehlt: ' + rule);
});

const appDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rhino-pruefung-test-'));
try {
    fs.mkdirSync(path.join(appDir, 'server'));
    fs.mkdirSync(path.join(appDir, 'www'));
    fs.writeFileSync(path.join(appDir, 'main.js'), 'var App = {};\nconst result = value?.id;\n');
    fs.writeFileSync(path.join(appDir, 'server', 'helper.js'), 'const values = Object.entries({ a: 1 });\n');
    fs.writeFileSync(path.join(appDir, 'www', 'client.js'), 'const ignored = 1n;\n');
    const warnings = pruefeRhinoKompatibilitaet(appDir);
    assert(warnings.some(function(entry) { return entry.file === 'main.js' && entry.line === 2 && entry.rule === 'optional-chaining'; }));
    assert(warnings.some(function(entry) { return entry.file === 'server/helper.js' && entry.rule === 'object-entries'; }));
    assert(!warnings.some(function(entry) { return entry.file === 'www/client.js'; }), 'Client-Dateien dürfen nicht als serverseitig geprüft werden.');
} finally {
    removePath(appDir, { recursive: true, force: true });
}

console.log('Rhino compatibility tests passed.');

assert.equal(scanSource("const r = /(\\?.*)/; const s = '?.'; // ?.\n").filter(w => w.rule === 'optional-chaining').length, 0);
assert.equal(scanSource('obj?.field').filter(w => w.rule === 'optional-chaining').length, 1);
assert.equal(scanSource('`text ?. ${obj?.field}`').filter(w => w.rule === 'optional-chaining').length, 1);

assert.deepStrictEqual(scanSource('// Der `Käfig` und value?.x\n/* tag`x` ?? */\nvar x = "tag`test` ?. ??";'), []);
assert.deepStrictEqual(scanSource('var pattern = /tag`x`|a\\?\\.b/;'), []);
assert(scanSource('var text = `literal ?. ${value?.name}`;').some(w => w.rule === 'optional-chaining'));
assert(scanSource('tag /* comment */ `x`;').some(w => w.rule === 'tagged-template'));
