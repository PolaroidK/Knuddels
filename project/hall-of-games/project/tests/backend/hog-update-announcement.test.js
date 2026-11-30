const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('speichert öffentliche Ansage und Butler-Meldung unabhängig voneinander', () => {
  const values = {}, messages = [], storage = { getString: (key, fallback) => key in values ? values[key] : fallback, setString: (key, value) => { values[key] = value; } }, platform = { getDefaultBotUser: () => ({ sendPublicMessage: (text) => messages.push(text) }) };
  const context = { HOG: { core: {} } }, links = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogChannelCommandLinks.js'), 'utf8'), source = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogUpdateAnnouncement.js'), 'utf8');
  vm.runInNewContext(links, context, { filename: 'HogChannelCommandLinks.js' });
  vm.runInNewContext(source, context, { filename: 'HogUpdateAnnouncement.js' });
  const announcement = context.HOG.core.createUpdateAnnouncement(storage, platform);
  assert.match(announcement.text(), /Lobbys/); assert.match(announcement.save('🔄 Die Hall of Games startet gleich neu. Mit {Newsletter} bleibst du informiert.').message, /gespeichert/);
  assert.equal(announcement.text(), '🔄 Die Hall of Games startet gleich neu. Mit {Newsletter} bleibst du informiert.'); assert.match(announcement.saveButler('🔄 Der HOG-Butler startet jetzt neu; gleich geht es weiter.').message, /gespeichert/); assert.equal(announcement.butlerText(), '🔄 Der HOG-Butler startet jetzt neu; gleich geht es weiter.'); assert.equal(announcement.publish(), true); assert.equal(messages[0], '🔄 Die Hall of Games startet gleich neu. Mit °>Newsletter|/newsletter<° bleibst du informiert.');
});
