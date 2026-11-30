const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { parsePage } = require('../support/client-dom');
const client = path.resolve(__dirname, '../../src/client');

function setup() {
  const document = parsePage(fs.readFileSync(path.join(client, 'lobby.html'), 'utf8')), window = { Client: { pageData: { nick: 'Bea' } } }, sent = [];
  document.activeElement = document.body;
  document.querySelectorAll('*').forEach((node) => { node.contains = (target) => target === node || !!(target && target.closest('#' + node.id) === node); });
  const context = { window, Client: window.Client, document };
  vm.runInNewContext(fs.readFileSync(path.join(client, 'app/lobby-options.js'), 'utf8'), context); context.HogLobbyOptions = window.HogLobbyOptions;
  vm.runInNewContext(fs.readFileSync(path.join(client, 'app/lobby-participation.js'), 'utf8'), context);
  const byId = (id) => document.getElementById(id);
  return { document, byId, sent, render: (games, id = '', busy = false) => window.HogLobbyParticipation.render({ options: [] }, games, id, byId, (value) => value, (type, data) => sent.push({ type, data }), busy) };
}
const entry = (id, extra = {}) => ({ id, ownerNick: 'Alex', players: ['Alex'], playerCount: 1, maxPlayers: 2, options: {}, ...extra });

test('zeigt fremde wartende Partien nicht neben dem Konfigurationsformular', () => {
  const env = setup(); env.render([entry('eins'), entry('zwei')]);
  assert.equal(env.byId('lobby-participation').hidden, true);
  assert.equal(env.byId('lobby-creation').hidden, false);
  assert.equal(env.byId('participation-content').children.length, 0);
});

test('zeigt beim gezielten Beitritt ausschließlich die gewählte Partie und erhält Formularwerte', () => {
  const env = setup(); env.byId('invite-nick').value = 'Mein Gast'; env.render([entry('eins'), entry('zwei', { ownerNick: 'Chris', players: ['Chris'] })], 'zwei');
  assert.equal(env.byId('lobby-creation').hidden, true);
  assert.equal(env.byId('participation-title').textContent, 'Partie beitreten');
  assert.match(env.byId('participation-content').textContent, /Chris/);
  assert.doesNotMatch(env.byId('participation-content').textContent, /Alex/);
  env.byId('participation-content').querySelector('button').dispatch('click');
  assert.deepEqual(JSON.parse(JSON.stringify(env.sent)), [{ type: 'join', data: { id: 'zwei', options: {} } }]);
  env.render([]); assert.equal(env.byId('lobby-creation').hidden, false); assert.equal(env.byId('invite-nick').value, 'Mein Gast');
});

test('erhält den eigenen Wartestatus, Abbrechen und die Sperre während einer Anfrage', () => {
  const env = setup(), own = entry('meine', { own: true, ownerNick: 'Bea', players: ['Bea'] });
  env.render([own]); assert.equal(env.byId('participation-title').textContent, 'Deine Partie');
  assert.match(env.byId('participation-content').textContent, /Offene Lobbys/);
  env.byId('participation-content').querySelector('button').dispatch('click'); assert.equal(env.sent[0].type, 'cancel');
  env.render([own], '', true); assert.equal(env.byId('participation-content').querySelector('button').disabled, true);
});
