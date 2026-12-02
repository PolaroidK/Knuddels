// Stufe 3: Momente und Interesse erreichen nur zustimmende, anwesende Personen und wiederholen sich nicht.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHarness } = require('../../hilfen/plattform');

test('Momente brauchen die Einwilligung des Ziels, gelten mit Wartezeit je Paar und zeigen Fotos nur nach Freigabe', () => {
  const h = createHarness(), sender = h.user(1, { photo: true }), target = h.user(2, { photo: true }), third = h.user(3);
  h.seedProfile(sender); h.seedProfile(third); h.start();
  const moment = person => h.app.chatCommands.mag(sender, person.getNick());
  moment(target);
  assert.equal(h.publicMessages.length, 0, 'Kein Moment ohne Einwilligung des Ziels.');
  h.seedProfile(target, { allowMoments: false }); moment(target);
  assert.equal(h.publicMessages.length, 0, 'Kein Moment an Personen, die keine Momente erhalten möchten.');
  h.seedProfile(target); moment(target);
  assert.equal(h.publicMessages.length, 1);
  moment(target);
  assert.equal(h.publicMessages.length, 1, 'Dasselbe Paar wartet.');
  moment(third);
  assert.equal(h.publicMessages.length, 2, 'Ein anderes Ziel ist nicht gesperrt.');
  assert.ok(!JSON.stringify(h.publicMessages).includes('example.test/portrait'), 'Ohne Freigabe erscheint kein Profilfoto.');
  h.seedProfile(sender, { showPhoto: true }); h.advance(h.OM.config.momentCooldownMs); moment(target);
  assert.match(h.publicMessages.at(-1).message, /example\.test\/portrait/, 'Mit Freigabe erscheint das Profilfoto.');
});

test('Interesse wird einmal je Ziel zugestellt, nie an sich selbst und nicht an Abwesende', () => {
  const h = createHarness(), user = h.user(1), target = h.user(2), absent = h.user(3);
  for (const person of [user, target, absent]) h.seedProfile(person);
  h.start();
  const received = person => person.messages.filter(message => message.includes('zeigt Interesse')).length;
  h.receive(user, 'showInterest', { targetId: 2 }); h.receive(user, 'showInterest', { targetId: 2 });
  assert.equal(received(target), 1);
  h.receive(user, 'showInterest', { targetId: 1 });
  assert.equal(received(user), 0);
  h.setOnline([user, target]); h.app.onUserLeft(absent);
  h.receive(user, 'showInterest', { targetId: 3 });
  assert.equal(received(absent), 0);
});
