// Begrüßungstext: Platzhalter, KCode-Schutz und Grenzen.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHarness } = require('../../hilfen/knuddels.cjs');
const privateWelcomes = user => user.messages.filter(text => text.includes('img/welcome/lieblingschannel'));
function greeting(nick) {
  return '°>{font}RobotoBold<°°16°°[230,199,123]°Willkommen bei Radio MischWerk, °>' + nick + '|/w ' + nick + '<°.§°r° Viel Spaß beim Zuhören.';
}
function photoLink(url, nick) { return ' °>' + url + '<>--<>|/w ' + nick + '<°'; }
function fixture(options = {}) {
  const h = createHarness(undefined, { random: () => 0, ...options }), owner = h.user(1, 'Otterchen', 'owner');
  const session = h.open(owner);
  const appoint = person => { person.role = 'moderator'; };
  return { h, owner, session, appoint };
}
test('Nick und Foto verwenden den nativen Profillink; Begrüßung nutzt RobotoBold und Gold; der zweite Satz hat vollständigen Schriftreset', () => {
  const { h } = fixture(), person = h.user(2, 'Fotofreund'), displays = [];
  person.profilePhoto = 'https://example.invalid/profile.png';
  person.getProfileLink = display => { displays.push(display); return '°>' + display + '|/w Fotofreund<°'; };
  h.app.onUserJoined(person);
  assert.deepEqual(displays, ['Fotofreund', 'Profil öffnen']);
  assert.doesNotMatch(h.bot.messages[0], /°#°|[\r\n]/, 'Kein erzwungener Umbruch zwischen den Begrüßungssätzen');
  assert.equal(h.bot.messages[0], '°>{font}RobotoBold<°°16°°[230,199,123]°Willkommen bei Radio MischWerk, °>Fotofreund|/w Fotofreund<°.§°r° Viel Spaß beim Zuhören. °>https://example.invalid/profile.png<>--<>|/w Fotofreund<°');
  assert.deepEqual(person.photoSize, [24, 24]);
});
test('Nicknamen werden mit escapeKCode eingesetzt; Java-ähnliche Werte werden primitive Strings', () => {
  const { h } = fixture(), person = h.user(2, '_Nick°>/x|Text<°');
  const nick = person.nick;
  person.getNick = () => ({ toString: () => nick });
  person.getUserId = () => ({ valueOf: () => 2 });
  h.app.onUserJoined(person);
  assert.ok(h.escapedNicks.includes(nick));
  assert.ok(h.bot.messages[0].includes(nick.replace(/[_°<>\\|]/g, character => '\\' + character)));
});
test('Doppelte Hooks, Appstart, Refresh, Wiederöffnung und Rollenänderung erzeugen keine weitere Begrüßung', () => {
  const { h, appoint } = fixture(), person = h.user(2, 'BleibtHier');
  h.app.onUserJoined(person); h.app.onUserJoined(person);
  h.state(person, person.sessions[0]); h.open(person); appoint(person);
  h.app.onAppStart(); h.app.onUserJoined(person);
  assert.equal(h.bot.messages.length, 1);
  assert.deepEqual(h.store.data['mischwerk.state.v1']?.radioModeratorUserIds||[],[],'Keine native Ernennung durch Rollenwechsel');
  assert.ok(Object.keys(h.store.data).every(key => !/greet|welcome/i.test(key)));
});
