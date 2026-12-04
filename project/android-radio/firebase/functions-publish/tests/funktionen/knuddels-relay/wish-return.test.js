const assert = require("node:assert/strict");
const { test } = require("node:test");
const { NOW, fixture, signedRequest, projection } = require("../../../../test-support/relay-fixture.cjs");

async function ready(count = 1) {
  const f = fixture();
  f.docs.set("station/current", { wishboxOpen: true, updatedAt: f.Timestamp.fromMillis(NOW - 100) });
  for (let i = 0; i < count; i++) {
    f.clock.now = NOW + i;
    await f.submit("user_" + i, "wish_" + String(i).padStart(2, "0"), "Interpret " + i + " – 🎧", "Name " + i);
  }
  f.clock.now = NOW + count;
  return f;
}

test("Auslieferung ist älteste zuerst, enthält genau drei erlaubte Felder und höchstens zehn Wünsche", async () => {
  const f = await ready(12);
  const result = await f.call(signedRequest(projection(f.clock.now), f.clock.now));
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.wishes.length, 10);
  assert.deepEqual(result.body.wishes.map((wish) => wish.submissionId), Array.from({ length: 10 }, (_, i) => "wish_" + String(i).padStart(2, "0")));
  assert.deepEqual(Object.keys(result.body.wishes[0]).sort(), ["displayName", "submissionId", "text"]);
  assert.equal(f.queries, 1);
  assert.equal(result.headers["Cache-Control"], "no-store");
});

test("Verlorene Antwort und identisches updatedAt liefern erneut, ohne Sender-/Wunsch-Writes", async () => {
  const f = await ready();
  const req = signedRequest(projection(f.clock.now), f.clock.now);
  const first = await f.call(req);
  const writes = f.writes.length;
  const repeat = await f.call(req);
  assert.deepEqual(repeat.body.wishes, first.body.wishes);
  assert.equal(f.writes.length, writes);
  assert.equal(f.queries, 2);
});

for (const state of ["received", "queued", "preparing", "playing", "done", "discarded"]) {
  test("Quittierung " + state + " beendet Auslieferung im selben POST", async () => {
    const f = await ready();
    const update = { submissionId: "wish_00", state, position: state === "queued" ? 4 : null };
    const result = await f.call(signedRequest(projection(f.clock.now, [update]), f.clock.now));
    assert.deepEqual(result.body.wishes, []);
    assert.equal(f.docs.has("pendingWishes/wish_00"), false);
    assert.equal(f.docs.get("users/user_0/wishStatuses/wish_00").state, state);
    f.clock.now++;
    assert.deepEqual((await f.call(signedRequest(projection(f.clock.now), f.clock.now))).body.wishes, []);
  });
}

test("pending ist keine Quittierung", async () => {
  const f = await ready();
  const result = await f.call(signedRequest(projection(f.clock.now, [{ submissionId: "wish_00", state: "pending", position: null }]), f.clock.now));
  assert.equal(result.body.wishes.length, 1);
});

test("Fristablauf ist serverseitig discarded; keine Ausgabe, keine spätere Wiederbelebung", async () => {
  const f = await ready();
  f.clock.now = NOW + 180_000;
  const result = await f.call(signedRequest(projection(f.clock.now), f.clock.now));
  assert.deepEqual(result.body.wishes, []);
  assert.equal(f.queries, 1);
  assert.equal(f.docs.has("pendingWishes/wish_00"), false);
  assert.equal(f.docs.get("users/user_0/wishStatuses/wish_00").state, "discarded");
  f.clock.now++;
  await f.call(signedRequest(projection(f.clock.now, [{ submissionId: "wish_00", state: "queued", position: 2 }]), f.clock.now));
  assert.equal(f.docs.get("users/user_0/wishStatuses/wish_00").state, "discarded");
});

test("Verspätete erste Quittierung nach Ablauf wird ebenfalls verworfen", async () => {
  const f = await ready();
  f.clock.now = NOW + 180_000;
  await f.call(signedRequest(projection(f.clock.now, [{ submissionId: "wish_00", state: "received", position: null }]), f.clock.now));
  assert.equal(f.docs.get("users/user_0/wishStatuses/wish_00").state, "discarded");
});

test("Ein bestätigter Wunsch bleibt nach Ablauf seiner früheren Übermittlungsfrist aktiv", async () => {
  const f = await ready();
  await f.call(signedRequest(projection(f.clock.now, [{ submissionId: "wish_00", state: "received", position: null }]), f.clock.now));
  f.clock.now = NOW + 180_000;
  await f.call(signedRequest(projection(f.clock.now, [{ submissionId: "wish_00", state: "queued", position: 1 }]), f.clock.now));
  assert.equal(f.docs.get("users/user_0/wishStatuses/wish_00").state, "queued");
});

test("401, 400, 409 und 405 liefern niemals wishes und fragen den Rückkanal nicht ab", async () => {
  const f = await ready();
  const invalidAuth = signedRequest(projection(f.clock.now), f.clock.now);
  invalidAuth.body.sig = "0".repeat(64);
  const invalidSchema = signedRequest({}, f.clock.now);
  const stale = signedRequest(projection(NOW - 45_001), f.clock.now);
  const older = signedRequest(projection(NOW - 101), f.clock.now);
  const get = { ...signedRequest(projection(f.clock.now), f.clock.now), method: "GET" };
  for (const [req, code] of [[invalidAuth, 401], [invalidSchema, 400], [stale, 409], [older, 409], [get, 405]]) {
    const result = await f.call(req);
    assert.equal(result.statusCode, code);
    assert.equal(Object.hasOwn(result.body, "wishes"), false);
  }
  assert.equal(f.queries, 0);
});

test("Großer abgelaufener Bestand wird ohne Nachladeschleife auf zehn Einträge begrenzt", async () => {
  const f = await ready(12);
  f.clock.now = NOW + 180_020;
  const result = await f.call(signedRequest(projection(f.clock.now), f.clock.now));
  assert.deepEqual(result.body.wishes, []);
  assert.equal(f.queries, 1);
  assert.equal([...f.docs.keys()].filter((key) => key.startsWith("pendingWishes/")).length, 2);
});

test("Zehn maximal maskierte Wünsche bleiben unter dem eigenen 32-KiB-Antwortschutz", async () => {
  const f = fixture();
  f.docs.set("station/current", { wishboxOpen: true, updatedAt: f.Timestamp.fromMillis(NOW - 1) });
  // Gültige maximale Eingaben mit JSON-Maskierung; Steuerzeichen werden schon bei Annahme abgewiesen.
  for (let i = 0; i < 10; i++) {
    const id = String(i).padStart(80, "a");
    await f.submit("user_" + i, id, '\\'.repeat(300), '\\'.repeat(50));
  }
  const result = await f.call(signedRequest(projection(), NOW));
  assert.equal(result.body.wishes.length, 10);
  const body = JSON.stringify(result.body);
  assert.ok(body.length <= 32_768, "UTF-16-Antwort passt in den Knuddels-Schutzrahmen");
  assert.ok(Buffer.byteLength(body, "utf8") <= 32_768, "UTF-8-Antwort passt in den Knuddels-Schutzrahmen");
  assert.equal(f.queries, 1);
});
test('Die gesamte zusammengesetzte Antwort wahrt UTF-16 und UTF-8 einschließlich Regieauftrag', () => {
  const { fitKnuddelsReply } = require('../../../pending-wishes');
  const reply = { accepted: true, serverTime: NOW, wishes: Array.from({ length: 10 }, (_, index) => ({
    submissionId: 'w'.repeat(78) + index, text: '🎵'.repeat(150), displayName: 'ü'.repeat(50), origin: 'android' })),
    scheduleCommands: [{ commandId: 'schedule', entry: { topic: 'Sendethema' } }],
    moderatorCommands: [{ commandId: 'moderator', nick: 'Prüfnick' }],
    studioWishCommands: [{ commandId: 'a'.repeat(64), submissionId: 'knuddels:42', action: 'prepare',
      expectedState: 'received', expectedPosition: 3, expectedSourceUpdatedAt: NOW,
      sessionId: 's'.repeat(128), expiresAt: NOW + 120000 }] };
  const full = fitKnuddelsReply(reply);
  assert.equal(full.wishes.length, 10); assert.equal(full.studioWishCommands.length, 1);
  reply.scheduleCommands[0].entry.topic = '界'.repeat(10000);
  const bounded = fitKnuddelsReply(reply), json = JSON.stringify(bounded);
  assert.ok(bounded.wishes.length < 10); assert.ok(json.length <= 32768); assert.ok(Buffer.byteLength(json, 'utf8') <= 32768);
  assert.equal(bounded.studioWishCommands.length, 1);
  assert.equal(reply.wishes.length, 10, 'Die Auswahl ändert keine noch ausstehenden Wünsche');
  reply.scheduleCommands[0].entry.topic = 'x'.repeat(32768);
  assert.equal(fitKnuddelsReply(reply), null, 'Eine allein bereits zu große Pflichtantwort darf nicht als accepted versendet werden');
});
