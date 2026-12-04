// Stufe 2: Kernaktion am echten AppRunner mit dem gebauten Stand (Voraussetzung: npm run build).
// Der App-Start selbst ist im Versionstor abgedeckt; hier zählt der Kontaktanzeigen-Ablauf samt Neustart.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { areaPaths, tempDir } = require('../../../tools/testing/paths.cjs');

const { emulatorRoot } = require('../../../tools/userapp-paths.cjs');
const { distRoot } = areaPaths('only-men');

test('verifizierter Nutzer aktiviert OnlyMen und speichert eine Anzeige, ein zweiter sieht sie, und sie übersteht den Neustart', t => {
  assert.ok(fs.existsSync(path.join(distRoot, 'main.js')), `Gebauter Stand fehlt: ${distRoot} (vorher npm run build).`);
  const { AppRunner } = require(path.join(emulatorRoot, 'runtime', 'appRunner'));
  const runner = new AppRunner(distRoot, { appName: 'OnlyMen', botNick: 'James' }, { persistenceRoot: tempDir('only-men', { t, prefix: 'grundtest-' }) });
  const errors = [], received = [];
  runner.setEventHandler(new Proxy({}, { get: (_, event) => (...args) => {
    if (event === 'onLog' && args[0] === 'error') errors.push(args[1]);
    if (event === 'onSessionEvent') received.push({ nick: args[0], type: args[2], data: args[3] });
  } }));
  t.after(() => runner.shutdown());
  runner.start();
  const join = (nick, age, verified) => runner.userJoin(nick, 'Male', age, false, 'Browser', verified);
  const session = (user, mode) => user._sessions.find(entry => entry._viewModeName === mode)?._sessionId;
  const send = (user, mode, type, data = {}) => runner.handleClientEvent(user.getNick(), session(user, mode), type, data);

  const contact = join('Kontakt', 30, true), visitor = join('Besucher', 28, true), minor = join('Jugendlicher', 17, true);
  assert.ok(session(contact, 'Headerbar') && session(visitor, 'Headerbar'), 'Berechtigte erhalten die Headerbar.');
  assert.equal(minor._sessions.length, 0, 'Minderjährige erhalten keine Ansicht.');

  send(contact, 'Headerbar', 'acceptPrivacy');
  send(contact, 'Headerbar', 'saveProfile', { status: 'Lust auf Nachrichten', about: 'Grundtest' });
  send(visitor, 'Headerbar', 'acceptPrivacy');
  send(visitor, 'Headerbar', 'openLounge');
  send(visitor, 'Overlay', 'refreshProfiles');
  const seen = received.filter(event => event.nick === 'Besucher' && event.type === 'profilesUpdated').flatMap(event => event.data.profiles);
  assert.ok(seen.some(profile => profile.displayName === 'Kontakt' && profile.about === 'Grundtest'), 'Der zweite Nutzer sieht die Anzeige.');

  runner.restart();
  const { OM } = runner.vmContext;
  assert.equal(contact.getPersistence().getObject(OM.config.profileKey, {}).hasAcceptedPrivacy, true, 'Die Einwilligung bleibt gespeichert.');
  assert.ok(runner.appPersistence.objects[OM.config.presenceKey].some(entry => entry.displayName === 'Kontakt' && entry.about === 'Grundtest'),
    'Die Anzeige steht nach dem Neustart wieder in der Präsenzliste.');
  assert.deepEqual(errors, []);
});
