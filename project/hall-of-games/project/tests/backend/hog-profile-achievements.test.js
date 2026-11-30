const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const file = path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogProfileAchievements.js');
function player() {
  const numbers = {}, objects = {};
  return { getPersistence: () => ({ addNumber: (key, amount) => { numbers[key] = (numbers[key] || 0) + amount; return numbers[key]; }, getNumber: (key, fallback) => key in numbers ? numbers[key] : fallback, setNumber: (key, value) => { numbers[key] = value; }, getObject: (key, fallback) => key in objects ? objects[key] : fallback, setObject: (key, value) => { objects[key] = value; } }), numbers, objects };
}
function setup() {
  const users = { 1: player(), 2: player(), 3: player() }, topLists = [], entries = [], removed = [], context = { HOG: { core: {} }, KnuddelsServer: { getToplistAccess: () => ({ createOrUpdateToplist: (key, name) => { const toplist = { key, name }; topLists.push(toplist); return toplist; } }), getAppProfileEntryAccess: () => ({ getAppProfileEntry: (key) => key.indexOf('hog:profile:') === 0 ? { key } : null, removeEntry: (entry) => removed.push(entry.key), createOrUpdateEntry: (toplist, display) => entries.push({ toplist, display }) }) }, ToplistDisplayType: { ValueAndRank: 'value-and-rank' } };
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), context, { filename: 'HogProfileAchievements.js' });
  return { users, topLists, entries, removed, achievements: context.HOG.core.createProfileAchievements((id) => users[id]) };
}

test('ersetzt die alten Statistik-Einträge durch vier unterschiedliche Profil-Erfolge', () => {
  const { achievements, topLists, entries, removed } = setup();
  assert.equal(achievements.install(), true);
  assert.deepEqual(topLists.map((entry) => entry.name), ['Spielentdecker – Spiele', 'Duellmeister – Siege', 'KI-Bezwinger – Siege', 'Solo-Profi – Abschlüsse']);
  assert.equal(entries.length, 4); assert.ok(entries.every((entry) => entry.display === 'value-and-rank'));
  assert.deepEqual(removed, ['hog:profile:games', 'hog:profile:wins', 'hog:profile:best-streak', 'hog:profile:variety']);
});

test('wertet Spielentdeckung, Duelle, KI und Solo ohne Überschneidung', () => {
  const { achievements, users } = setup(), keys = achievements.keys;
  achievements.record('Knack', { phase: 'finished', winner: '1', players: [{ id: '1' }, { id: '2' }] }, '1');
  achievements.record('Knack', { phase: 'finished', winner: '1', players: [{ id: '1' }, { id: '2' }] }, '1');
  achievements.record('Schach', { phase: 'finished', winner: '1', players: [{ id: '1' }, { id: 'computer', computer: true }] }, '1');
  achievements.record('Knuddelpärchen', { phase: 'finished', solo: true, players: [{ id: '1' }] });
  achievements.record('Knuddelminen', { phase: 'finished', solo: true, abandoned: true, players: [{ id: '1' }] });
  assert.equal(users[1].numbers[keys.explorer], 4); assert.equal(users[2].numbers[keys.explorer], 1);
  assert.equal(users[1].numbers[keys.duels], 2); assert.equal(users[1].numbers[keys.aiWins], 1); assert.equal(users[1].numbers[keys.solo], 1);
});

test('registriert dieselbe fertig gemeldete Partie höchstens einmal', () => {
  const { achievements, users } = setup(), game = { phase: 'finished', winner: '1', players: [{ id: '1' }, { id: '2' }] };
  assert.equal(achievements.record('Knack', game, '1'), true); assert.equal(achievements.record('Knack', game, '1'), false);
  assert.equal(users[1].numbers[achievements.keys.explorer], 1); assert.equal(users[1].numbers[achievements.keys.duels], 1);
});

test('übernimmt vorhandene menschliche Spielarten und Duellsiege einmalig aus der Ranglistenstatistik', () => {
  const { achievements, users } = setup(), keys = achievements.keys;
  users[1].objects['hog:lobby:stats:knack'] = { games: 8, wins: 5, draws: 1 };
  users[1].objects['hog:lobby:stats:schach'] = { games: 3, wins: 2, draws: 0 };
  assert.equal(achievements.migrateHumanHistory(users[1], ['knack', 'schach']), true);
  assert.equal(users[1].numbers[keys.explorer], 2); assert.equal(users[1].numbers[keys.duels], 7);
  assert.equal(achievements.migrateHumanHistory(users[1], ['knack', 'schach']), false);
  assert.equal(users[1].numbers[keys.explorer], 2); assert.equal(users[1].numbers[keys.duels], 7);
});
