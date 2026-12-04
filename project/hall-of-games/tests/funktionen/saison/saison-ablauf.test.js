// Saisonrechte, Wertung, Einsätze, Auszahlungen und Spenden: Stände und Zahlungen werden genau einmal gebucht.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadBackend, plain } = require('../../hilfen/backend');

const moderator = { isChannelModerator: () => true }, guest = { isChannelModerator: () => false };

function player(id, nick) {
  const numbers = {};
  return { numbers, getUserId: () => id, getNick: () => nick, getPersistence: () => ({ addNumber: (key, value) => { numbers[key] = (numbers[key] || 0) + value; }, getNumber: (key, fallback) => key in numbers ? numbers[key] : fallback }) };
}

function setup() {
  const objects = {}, numbers = {}, strings = {}, messages = [], profileEntries = [], users = { 1: player(1, 'Alex'), 2: player(2, 'Bea') };
  const storage = { getObject: (key, fallback) => objects[key] || fallback, setObject: (key, value) => { objects[key] = value; }, deleteObject: key => { delete objects[key]; },
    getNumber: (key, fallback) => key in numbers ? numbers[key] : fallback, setNumber: (key, value) => { numbers[key] = value; },
    getString: (key, fallback) => strings[key] || fallback, setString: (key, value) => { strings[key] = value; } };
  const globals = {
    KnuddelsServer: { getDefaultBotUser: () => ({ sendPrivateMessage: text => messages.push(text) }),
      getToplistAccess: () => ({ createOrUpdateToplist: (key, name) => ({ key, name }), getToplist: key => ({ key }) }),
      getAppProfileEntryAccess: () => ({ createOrUpdateEntry: toplist => profileEntries.push(toplist.key), getAppProfileEntry: key => ({ key }), removeEntry() {} }) },
    ToplistDisplayType: { ValueAndRank: 'value-and-rank' },
    UserPersistenceNumbers: { getSortedEntries: key => Object.values(users).map(user => ({ getUser: () => user, getValue: () => user.numbers[key] || 0 })).filter(entry => entry.getValue()).sort((a, b) => b.getValue() - a.getValue()) },
  };
  const { HOG } = loadBackend(['HogSeasonPrizePool', 'HogSeasonRegistration', 'HogSeasonRanking', 'HogSeasonOverview', 'HogSeasonSettlement', 'HogSeason'].map(name => 'core/' + name + '.js'), { core: [], globals });
  let now = 1234;
  const make = (pool, onFinish) => HOG.core.createSeason(storage, id => users[id], () => now, pool, onFinish);
  return { make, users, objects, numbers, messages, profileEntries, setNow: value => { now = value; } };
}

const points = (users, number = 1) => [users[1].numbers[`hog:season:${number}:points`] ?? 0, users[2].numbers[`hog:season:${number}:points`] ?? 0];

test('nur MCMs starten und beenden Saisons; Archiv und Profilwert überstehen einen Neustart', () => {
  const v = setup(), season = v.make();
  assert.equal(season.command(guest, 'start'), null); assert.match(v.messages[0], /nur für Channelmoderatoren/);
  assert.equal(season.command(moderator, 'start').number, 1);
  assert.equal(season.command(moderator, 'start'), null, 'Keine zweite laufende Saison.');
  assert.equal(season.command(moderator, 'end').number, 1);
  assert.equal(v.objects['hog:season:archive:1'].endedAt, 1234);
  assert.equal(v.make().install(), true);
  assert.equal(v.profileEntries.at(-1), 'hog:season:1:points');
});

test('wertet nur ausgewählte Spiele angemeldeter Personen mit drei, einem und null Punkten und nach dem Ende nichts mehr', () => {
  const v = setup(), season = v.make();
  season.start(moderator, { name: 'Herbstliga', games: ['billiard'], startAt: 1300, endAt: 3000 });
  season.register(v.users[1]); season.register(v.users[2]); v.setNow(1300);
  for (const [game, winner, loser, draw, counted] of [['knuddelmory', 1, 2, false, false], ['billiard', 1, 2, false, true], ['billiard', 1, 2, true, true], ['billiard', 1, 3, false, false]]) {
    assert.equal(season.recordResult(game, winner, loser, draw), counted, `${game} ${winner}-${loser}`);
  }
  assert.deepEqual(points(v.users), [4, 1]);
  assert.deepEqual(plain(season.leaderboard().entries), [{ nick: 'Alex', points: 4 }, { nick: 'Bea', points: 1 }]);
  season.command(moderator, 'end');
  assert.equal(season.recordResult('billiard', 1, 2, false), false);
});

test('verarbeitet jeden Einsatz einmal, schließt die Anmeldung am Start und zahlt den festen Anteil samt Übertrag aus', () => {
  const v = setup(), paid = [], pending = [];
  const pool = { availableFor: () => 750, collect: (user, cents, reason, success) => { pending.push(success); return true; }, pay: (user, cents, reason, success) => { paid.push([user.getNick(), cents]); success(); } };
  const season = v.make(pool);
  season.start(moderator, { name: 'Fair Play', games: ['billiard'], startAt: 1300, endAt: 2000, entryFeeCents: 500 });
  assert.equal(season.register(v.users[1]).pending, true);
  assert.equal(season.register(v.users[1]).error, 'Dein Einsatz wird gerade verarbeitet.');
  season.register(v.users[2]); pending.forEach(confirm => confirm());
  assert.equal(season.detailsFor(v.users[1]).potCents, 1000);
  v.setNow(1300); assert.equal(season.register(v.users[1]).error, 'Die Anmeldung ist seit Saisonstart geschlossen.');
  season.recordResult('billiard', 1, 2, false); v.numbers['hog:season:jackpot-cents'] = 500;
  v.setNow(2000); assert.equal(season.active(), null);
  assert.deepEqual(paid, [['Alex', 560], ['Bea', 160]]);
  assert.equal(v.objects['hog:season:archive:1'].rolloverCents, 280); assert.equal(v.numbers['hog:season:jackpot-cents'], 780);
});

test('archiviert fehlgeschlagene Auszahlungen zum erneuten Versuch und meldet das automatische Ende genau einmal', () => {
  const v = setup(), ended = []; let attempts = 0;
  const pool = { collect: (user, cents, reason, success) => success(), pay: (user, cents, reason, success, failure) => { if (++attempts === 1) failure('Topf noch nicht verfügbar'); else success(); } };
  const season = v.make(pool, entry => ended.push(entry.name));
  season.start(moderator, { name: 'Finale', games: ['billiard'], startAt: 1300, endAt: 2000, entryFeeCents: 500 });
  season.register(v.users[1]); season.register(v.users[2]); v.setNow(1300); season.recordResult('billiard', 1, 2, false);
  v.setNow(2000); season.active(); season.active();
  assert.deepEqual(ended, ['Finale']);
  assert.equal(season.history()[0].payouts[0].status, 'failed');
  assert.match(season.retryPayouts(1).message, /erneut versucht/);
  assert.equal(season.history()[0].payouts[0].status, 'paid');
});

test('die Saison-Einrichtung steht nur MCMs offen und startet nur mit bekannten Spielen', () => {
  const messages = [], started = [];
  const { HOG } = loadBackend(['core/HogViewSessions.js', 'ui/HogSeasonSetup.js'], { core: [], globals: {
    HOG: { version: '1.0', core: { getChannelColours: () => ({}), htmlFile: (pathname, data) => ({ pathname, data }) }, ui: {} },
    KnuddelsServer: { getDefaultBotUser: () => ({ sendPrivateMessage: text => messages.push(text) }) }, AppViewMode: { Popup: 'popup' },
    AppContent: { popupContent: file => { const loading = { enabled: true, setEnabled(value) { this.enabled = value; } }; return { file, getLoadConfiguration: () => loading, setResponsive() {} }; } } } });
  const session = { remove() {} }, user = { getUserId: () => 1, getNick: () => 'Alex', isChannelModerator: () => true, canShowAppViewMode: () => true, sendAppContent: () => session };
  const dialog = HOG.ui.createSeasonSetup({ active: () => null, start: (actor, config) => { started.push(config); return { number: 1 }; } }, { list: () => [{ id: 'billiard', title: 'Billard' }] });
  assert.equal(dialog.open({ ...user, isChannelModerator: () => false }), null); assert.match(messages[0], /nur für Channelmoderatoren/);
  dialog.open(user);
  dialog.onEventReceived(user, 'hog:season:start', { name: 'Herbstliga', games: ['unbekannt'] }, session);
  assert.equal(started.length, 0); assert.match(messages.at(-1), /mindestens ein Spiel/);
  dialog.onEventReceived(user, 'hog:season:start', { name: 'Herbstliga', description: 'Test', games: ['billiard', 'unbekannt', 'billiard'] }, session);
  assert.deepEqual(plain(started), [{ name: 'Herbstliga', description: 'Test', games: ['billiard'] }]);
});

test('Spenden zählen erst nach Bestätigung genau einmal und nur mit gültigem Betrag und vollständigen Würdigungen', () => {
  const numbers = {}, strings = {}, publicMessages = [], callbacks = [], user = { getUserId: () => 7, getNick: () => 'Alex', getProfileLink: text => '[profile=' + text + ']' };
  const storage = { getNumber: (key, fallback) => key in numbers ? numbers[key] : fallback, setNumber: (key, value) => { numbers[key] = value; }, getString: (key, fallback) => key in strings ? strings[key] : fallback, setString: (key, value) => { strings[key] = value; } };
  const { HOG } = loadBackend(['core/HogSeasonDonation.js'], { core: [], globals: { KnuddelsServer: { getPersistence: () => storage, getDefaultBotUser: () => ({ sendPublicMessage: text => publicMessages.push(text) }) } } });
  const donation = HOG.core.createSeasonDonation(storage, { availableFor: () => 1000, collect: (entry, cents, reason, success, failure) => { callbacks.push({ success, failure }); return true; } }, () => 1234);
  assert.match(donation.donate(user, 99).error, /mindestens 1/);
  donation.donate(user, 100); callbacks[0].failure('Limit');
  assert.equal(donation.status(user).potCents, 0); assert.equal(publicMessages.length, 0);
  assert.equal(donation.donate(user, 500).pending, true); assert.match(donation.donate(user, 500).error, /gerade verarbeitet/);
  callbacks[1].success();
  assert.equal(donation.status(user).potCents, 500); assert.match(publicMessages[0], /\[profile=Alex\].*5,00 Knuddel/);
  assert.match(donation.saveTemplates(donation.templates().slice(0, 3)).error, /vier Stufen/);
});
