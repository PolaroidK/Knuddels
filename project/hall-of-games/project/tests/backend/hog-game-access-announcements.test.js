const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogGameAccessAnnouncements.js'), 'utf8');
function setup() {
  const values = {}, context = { HOG: { core: {} }, KnuddelsServer: { getPersistence: () => ({ getString: (key, fallback) => key in values ? values[key] : fallback, setString: (key, value) => { values[key] = value; } }) } };
  vm.runInNewContext(source, context, { filename: 'HogGameAccessAnnouncements.js' });
  return { values, announcements: context.HOG.core.createGameAccessAnnouncements() };
}

test('pflegt getrennte Texte für Sperrung und Freigabe eines Spiels', () => {
  const value = setup(), templates = value.announcements.templates();
  assert.deepEqual(JSON.parse(JSON.stringify(templates.map((entry) => entry.key))), ['locked', 'opened', 'entry-unavailable']);
  assert.match(value.announcements.message({ title: 'Knuno' }, true), /Knuno.*gesperrt/);
  assert.match(value.announcements.message({ title: 'Knuno' }, false), /Knuno.*geöffnet/);
  templates[0].text = '⛔ {{game}} pausiert gerade.'; templates[1].text = '✅ {{game}} ist wieder bereit.';
  assert.equal(value.announcements.saveTemplates(templates).error, undefined);
  assert.equal(value.announcements.message({ title: 'Knuno' }, true), '⛔ Knuno pausiert gerade.');
  assert.match(value.announcements.saveTemplates([{ key: 'locked', text: 'Ohne Platzhalter' }]).error, /Sperrung und Freigabe/);
});

test('pflegt den privaten Einstiegstext ohne Spielplatzhalter und erhält alte gespeicherte Spieltexte', () => {
  const value = setup(), key = 'hog:game-access-announcements';
  value.values[key] = JSON.stringify([{ key: 'locked', text: '{{game}} wartet gerade auf ein Update.' }, { key: 'opened', text: '{{game}} ist jetzt wieder spielbar.' }]);
  assert.equal(value.announcements.templates()[0].text, '{{game}} wartet gerade auf ein Update.');
  assert.match(value.announcements.entryUnavailableMessage(), /Spieleübersicht/);
  const templates = value.announcements.templates();
  templates[2].text = 'Die Spieleübersicht ist gerade nicht verfügbar. Bitte melde dich beim Channelteam.';
  assert.equal(value.announcements.saveTemplates(templates).error, undefined);
  assert.equal(value.announcements.entryUnavailableMessage(), templates[2].text);
  assert.equal(value.announcements.saveTemplates(templates.slice(0, 2)).error, undefined);
  assert.equal(value.announcements.entryUnavailableMessage(), templates[2].text);
  templates[2].text = '';
  assert.ok(value.announcements.saveTemplates(templates).error);
});
