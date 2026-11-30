const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const file = path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogSeason.js');
function player(id, nick) {
  const numbers = {};
  return { getUserId: () => id, getNick: () => nick, getPersistence: () => ({ addNumber: (key, value) => { numbers[key] = (numbers[key] || 0) + value; }, getNumber: (key, fallback) => key in numbers ? numbers[key] : fallback }), numbers };
}
function setup() {
  const objects = {}, numbers = {}, strings = {}, messages = [], toplists = [], profileEntries = [], removedEntries = [], users = { 1: player(1, 'Alex'), 2: player(2, 'Bea') }, storage = { getObject: (key, fallback) => objects[key] || fallback, setObject: (key, value) => { objects[key] = value; }, deleteObject: (key) => { delete objects[key]; }, getNumber: (key, fallback) => key in numbers ? numbers[key] : fallback, setNumber: (key, value) => { numbers[key] = value; }, getString: (key, fallback) => strings[key] || fallback, setString: (key, value) => { strings[key] = value; } }, context = { HOG: { core: {} }, KnuddelsServer: { getDefaultBotUser: () => ({ sendPrivateMessage: (text, recipients) => messages.push({ text, recipients }) }), getToplistAccess: () => ({ createOrUpdateToplist: (key, name) => { const toplist = { key, name }; toplists.push(toplist); return toplist; }, getToplist: (key) => ({ key }) }), getAppProfileEntryAccess: () => ({ createOrUpdateEntry: (toplist, display) => profileEntries.push({ toplist, display }), getAppProfileEntry: (key) => ({ key }), removeEntry: (entry) => removedEntries.push(entry) }) }, ToplistDisplayType: { ValueAndRank: 'value-and-rank' }, UserPersistenceNumbers: { getSortedEntries: (key) => Object.keys(users).map((id) => ({ getUser: () => users[id], getValue: () => users[id].numbers[key] || 0 })).filter((entry) => entry.getValue()).sort((a, b) => b.getValue() - a.getValue()) } }; let current = 1234;
  ['HogSeasonPrizePool.js', 'HogSeasonRegistration.js', 'HogSeasonRanking.js', 'HogSeasonOverview.js', 'HogSeasonSettlement.js', 'HogSeason.js'].forEach((name) => vm.runInNewContext(fs.readFileSync(path.join(path.dirname(file), name), 'utf8'), context, { filename: name }));
  const makeSeason = (pool, onAutomaticFinish) => context.HOG.core.createSeason(storage, (id) => users[id], () => current, pool, onAutomaticFinish);
  return { objects, numbers, strings, messages, toplists, profileEntries, removedEntries, users, setNow: (value) => { current = value; }, makeSeason, season: makeSeason() };
}

test('startet und beendet Saisons ausschließlich durch MCM-Befehle', () => {
  const { season, messages, objects, toplists, strings, profileEntries } = setup(), moderator = { isChannelModerator: () => true }, guest = { isChannelModerator: () => false };
  assert.equal(season.command(guest, 'start'), null); assert.equal(season.command(moderator, 'start').number, 1); assert.equal(toplists[0].name, 'Hall of Games – Saison 1');
  assert.equal(season.command(moderator, 'start'), null); assert.equal(season.command(moderator, 'end').number, 1); assert.equal(season.active(), null); assert.equal(objects['hog:season:archive:1'].endedAt, 1234);
  assert.equal(strings['hog:season:profile-key'], 'hog:season:1:points'); assert.equal(profileEntries[0].display, 'value-and-rank'); assert.match(messages[0].text, /nur für Channelmoderatoren/); assert.match(messages.at(-1).text, /beendet/);
});

test('verwendet für die nächste Saison denselben fünften Profilplatz', () => {
  const { season, removedEntries, profileEntries } = setup(), moderator = { isChannelModerator: () => true };
  season.command(moderator, 'start'); season.command(moderator, 'end'); season.command(moderator, 'start');
  assert.equal(removedEntries[0].key, 'hog:season:1:points'); assert.equal(profileEntries[1].toplist.key, 'hog:season:2:points');
});

test('stellt den letzten Saisonwert nach einem App-Neustart erneut im Profil bereit', () => {
  const { season, profileEntries } = setup(), moderator = { isChannelModerator: () => true };
  season.command(moderator, 'start'); season.command(moderator, 'end'); assert.equal(season.install(), true);
  assert.equal(profileEntries.at(-1).toplist.key, 'hog:season:1:points');
});

test('wertet aktive Saisons mit drei, einem und null Punkten', () => {
  const { season, users, setNow } = setup(), moderator = { isChannelModerator: () => true };
  season.start(moderator, { games: ['billiard'], startAt: 1300, endAt: 3000 }); season.register(users[1]); season.register(users[2]); setNow(1300); season.recordResult('billiard', 1, 2, false); season.recordResult('billiard', 1, 2, true);
  assert.equal(users[1].numbers['hog:season:1:points'], 4); assert.equal(users[2].numbers['hog:season:1:points'], 1);
  assert.deepEqual(season.leaderboard().entries, [{ nick: 'Alex', points: 4 }, { nick: 'Bea', points: 1 }]);
  season.command(moderator, 'end'); assert.equal(season.recordResult('billiard', 1, 2, false), false);
});

test('behält Namen und wertet nur die ausgewählten Saisonspiele', () => {
  const { season, users, setNow } = setup(), moderator = { isChannelModerator: () => true };
  const started = season.start(moderator, { name: 'Herbstliga', description: 'Nur Klassiker', games: ['billiard'], startAt: 1300, endAt: 3000 }); season.register(users[1]); season.register(users[2]); setNow(1300);
  assert.equal(started.name, 'Herbstliga'); assert.deepEqual(started.games, ['billiard']); assert.equal(season.leaderboard().title, 'Herbstliga');
  assert.equal(season.recordResult('knuddelmory', 1, 2, false), false); assert.equal(season.recordResult('billiard', 1, 2, false), true);
  assert.equal(users[1].numbers['hog:season:1:points'], 3);
});

test('schließt Nachmeldungen am Start und zahlt den festen Saisonanteil aus', () => {
  const { season: unused, makeSeason, users, objects, numbers, setNow } = setup(), paid = [], moderator = { isChannelModerator: () => true }, pool = { collect: (user, cents, reason, success) => success(), pay: (user, cents, reason, success) => { paid.push({ nick: user.getNick(), cents, reason }); success(); } }, season = makeSeason(pool);
  assert.equal(unused.active(), null); season.start(moderator, { name: 'Fair Play', games: ['billiard'], startAt: 1300, endAt: 2000, entryFeeCents: 500 });
  assert.equal(season.register(users[1]).pending, true); assert.equal(season.register(users[2]).pending, true); assert.equal(season.detailsFor(users[1]).potCents, 1000);
  setNow(1300); assert.equal(season.register(users[1]).error, 'Die Anmeldung ist seit Saisonstart geschlossen.'); assert.equal(season.recordResult('billiard', 1, 3, false), false); assert.equal(season.recordResult('billiard', 1, 2, false), true); numbers['hog:season:jackpot-cents'] = 500;
  setNow(2000); assert.equal(season.active(), null); assert.deepEqual(paid.map((entry) => [entry.nick, entry.cents]), [['Alex', 560], ['Bea', 160]]); assert.equal(objects['hog:season:archive:1'].rolloverCents, 280); assert.equal(numbers['hog:season:jackpot-cents'], 780);
});

test('zeigt das Tageslimit und verarbeitet jeden Einsatz nur einmal', () => {
  const { makeSeason, users, setNow } = setup(), moderator = { isChannelModerator: () => true }, callbacks = [], pool = { availableFor: () => 750, collect: (user, cents, reason, success) => { callbacks.push(success); return true; }, pay: () => true }, season = makeSeason(pool);
  season.start(moderator, { games: ['billiard'], startAt: 1300, endAt: 3000, entryFeeCents: 500 });
  assert.equal(season.detailsFor(users[1]).availableCents, 750); assert.equal(season.register(users[1]).pending, true); assert.equal(season.detailsFor(users[1]).participants[0].nick, 'Alex'); assert.equal(season.register(users[1]).error, 'Dein Einsatz wird gerade verarbeitet.');
  setNow(1300); callbacks[0](); assert.equal(season.detailsFor(users[1]).joined, true); assert.equal(season.detailsFor(users[1]).potCents, 500);
});

test('archiviert Zahlungsfehler, zeigt die Saisonhistorie und versucht sie erneut', () => {
  const { makeSeason, users, setNow } = setup(), moderator = { isChannelModerator: () => true }; let attempts = 0;
  const pool = { collect: (user, cents, reason, success) => success(), pay: (user, cents, reason, success, failure) => { attempts += 1; if (attempts === 1) { failure('Topf noch nicht verfügbar'); } else { success(); } } }, season = makeSeason(pool);
  season.start(moderator, { name: 'Auszahlungstest', games: ['billiard'], startAt: 1300, endAt: 2000, entryFeeCents: 500 }); season.register(users[1]); season.register(users[2]); setNow(1300); season.recordResult('billiard', 1, 2, false); setNow(2000); season.active();
  assert.equal(season.history()[0].standings[0].nick, 'Alex'); assert.equal(season.history()[0].payouts[0].status, 'failed'); assert.match(season.history()[0].payouts[0].error, /Topf/); assert.match(season.retryPayouts(1).message, /erneut versucht/); assert.equal(season.history()[0].payouts[0].status, 'paid');
});

test('meldet das automatisch erreichte Saisonende einmal an den Newsletter-Aufrufer', () => {
  const { makeSeason, users, setNow } = setup(), moderator = { isChannelModerator: () => true }, ended = [], season = makeSeason(null, (entry) => ended.push(entry.name));
  season.start(moderator, { name: 'Finale', games: ['billiard'], startAt: 1300, endAt: 2000 }); season.register(users[1]); season.register(users[2]); setNow(2000); assert.equal(season.active(), null); assert.deepEqual(ended, ['Finale']); assert.equal(season.active(), null); assert.deepEqual(ended, ['Finale']);
});
