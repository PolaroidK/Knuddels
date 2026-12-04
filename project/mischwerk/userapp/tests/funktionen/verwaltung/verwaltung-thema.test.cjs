// /settopic: KCode, Java-Strings, Rechte und Längengrenze.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHarness } = require('../../hilfen/knuddels.cjs');
function fixture(serverMethods = {}) {
  const calls = [];
  let topic = 'Bisheriges Channel-Thema';
  const information = {
    getTopic: () => topic,
    setTopic(text, showMessage) { calls.push({ text, showMessage }); topic = text; }
  };
  const h = createHarness(undefined, { serverMethods: {
    getChannel: () => ({ getOnlineUsers: () => [], getChannelConfiguration: () => ({ getChannelInformation: () => information }) }), ...serverMethods
  } });
  const owner = h.user(1, 'Otterchen', 'owner');
  return { h, owner, calls, information, topic: () => topic, run: (text, person = owner) => h.app.chatCommands.settopic(person, text) };
}
test('/settopic übernimmt KCode und Java-Stringwerte unverändert, ohne Radio oder Appzustand zu ändern', () => {
  const f = fixture(), radio = f.h.open(f.owner), before = JSON.stringify(f.h.store.data), events = radio.events.length;
  const raw = '  °[230,199,123]°_Radio MischWerk_°r° °>{button}Info||call|/info<° ' + 'Musik '.repeat(60);
  f.run(new String(raw));
  assert.deepEqual(f.calls, [{ text: raw, showMessage: true }]);
  assert.equal(f.topic(), raw);
  assert.match(f.owner.messages.at(-1), /^Das Channel-Thema wurde aktualisiert\. Rücklesen unverändert/);
  assert.equal(JSON.stringify(f.h.store.data), before);
  assert.equal(f.owner.sessions.length, 1); assert.equal(radio.removed, false);
  assert.equal(radio.events.length, events); assert.equal(f.h.bot.messages.length, 0);
  f.run(raw);
  assert.equal(f.calls.length, 1, 'Gleiches Thema erzeugt keine erneute öffentliche Änderung');
  assert.match(f.owner.messages.at(-1), /bereits/);
});
test('/settopic verlangt bei jedem Aufruf authentifizierten Otterchen, Inhaberrecht und Anwesenheit', () => {
  const f = fixture();
  for (const [index, [nick, role, online]] of [
    ['Otterchen', 'listener', true], ['Otterchen', 'moderator', true], ['Otterchen', 'manager', true],
    ['Anderer Inhaber', 'owner', true], ['Otterchen', 'owner', false]
  ].entries()) {
    const person = f.h.user(10 + index, nick, role); person.online = online;
    f.run('Nicht erlaubt', person);
    assert.match(person.messages.at(-1), /Otterchen|MischWerk-Channel/);
  }
  const dj = f.h.user(30, 'Radio-Team'), radio = f.h.open(f.owner);
  f.h.event(f.owner, radio, 'mw:addRadioModerator', { nick: dj.nick });
  f.run('Nicht erlaubt', dj);
  assert.match(dj.messages.at(-1), /Nur Otterchen/);
  f.run('Erlaubt'); f.owner.role = 'listener'; f.run('Rechte verloren');
  assert.equal(f.calls.length, 1); assert.equal(f.topic(), 'Erlaubt');
});
test('Polaroid darf das Thema und die Vorlage als anwesender Mensch setzen, aber andere Rechte bleiben unverändert', () => {
  const f=fixture(), polaroid=f.h.user(31,'Polaroid','listener');
  assert.equal(f.h.runtime.canAdminister(polaroid), false);
  f.run('Neues Thema',polaroid); assert.equal(f.topic(),'Neues Thema');
  f.run('--buttons',polaroid); assert.match(f.topic(),/mitmachen\.png<>--<>\|https:\/\/www\.radio-mischwerk\.de/);
  const count=f.calls.length; f.run('--pruefen',polaroid); assert.equal(f.calls.length,count);
  polaroid.online=false; f.run('Nicht anwesend',polaroid); assert.equal(f.calls.length,count);
  polaroid.online=true; polaroid.userType='appbot'; f.run('Kein Mensch',polaroid); assert.equal(f.calls.length,count);
});
test('/settopic akzeptiert genau 2500 UTF-16-Zeichen und lehnt fehlenden, leeren oder längeren Text ab', () => {
  const f = fixture();
  for (const text of [undefined, null, '', ' \t\r\n ', 'a'.repeat(2501), '🎵'.repeat(1251)]) {
    f.run(text);
    assert.match(f.owner.messages.at(-1), /\/settopic TEXT|2\.500/);
  }
  assert.equal(f.calls.length, 0); assert.equal(f.topic(), 'Bisheriges Channel-Thema');
  const maximum = '🎵'.repeat(1250); f.run(maximum);
  assert.deepEqual(f.calls, [{ text: maximum, showMessage: true }]);
});
