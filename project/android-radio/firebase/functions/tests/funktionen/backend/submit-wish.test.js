const assert = require("node:assert/strict");
const { test } = require("node:test");
const { NOW, fixture } = require("../../../../test-support/relay-fixture.cjs");

function ready() {
  const f = fixture();
  f.docs.set("station/current", { wishboxOpen: true, updatedAt: f.Timestamp.fromMillis(NOW) });
  return f;
}

test("Ohne Anmeldung keine Firestore-Zugriffe", async () => {
  const f = ready();
  await assert.rejects(f.submit(null), { code: "unauthenticated" });
  assert.equal(f.reads, 0);
});

for (const text of ["", "x".repeat(301), "www.beispiel.de", "Titel https://example.com", 'Titel\u0000']) {
  test("Ungültiger Wunsch wird vor Datenbankzugriff abgewiesen: " + text.slice(0, 24), async () => {
    const f = ready();
    await assert.rejects(f.submit("user", "a", text), { code: "invalid-argument" });
    assert.equal(f.reads, 0);
    assert.equal(f.writes.length, 0);
  });
}

for (const station of [null, { wishboxOpen: false, age: 0 }, { wishboxOpen: true, age: 45_001 }, { wishboxOpen: true, age: -30_001 }]) {
  test("Geschlossene/fehlende/veraltete Box nimmt nichts an: " + JSON.stringify(station), async () => {
    const f = ready();
    if (station) f.docs.set("station/current", { wishboxOpen: station.wishboxOpen, updatedAt: f.Timestamp.fromMillis(NOW - station.age) });
    else f.docs.delete("station/current");
    await assert.rejects(f.submit("user"), (error) => error.details.relayCode === "CLOSED");
    assert.equal(f.writes.length, 0);
  });
}

test("Wunsch wird atomar pending gespeichert, keine UID oder Texte in öffentlicher Projektion", async () => {
  const f = ready();
  const result = await f.submit("user", "wish", "  Grüße   – 🎧  ", " Alex ");
  assert.equal(result.accepted, true);
  assert.equal(result.state, "pending");
  assert.equal(result.deliveryDeadlineAt, NOW + 180_000);
  assert.equal(f.writes.length, 6);
  const wish = f.docs.get('liveStudioWishes/' + require('node:crypto').createHash('sha256').update('wish').digest('hex'));
  assert.equal(wish.text, 'Grüße – 🎧');
  assert.equal(wish.provisional, true);
  assert.equal(wish.position, null);
  assert.equal(wish.uid, undefined);
  assert.equal(f.docs.get("pendingWishes/wish").text, "Grüße – 🎧");
  assert.equal(f.docs.get("pendingWishes/wish").displayName, "Alex");
  assert.equal(f.docs.get("wishOwners/wish").uid, "user");
  assert.equal(f.docs.get("users/user/wishStatuses/wish").state, "pending");
  assert.equal(f.docs.get("station/current").text, undefined);
  assert.equal(result.uid, undefined);
});

test("Gleiche ID ist idempotent, auch nach Schließen; Frist und Rate-Limit bleiben unverändert", async () => {
  const f = ready();
  await f.submit("user");
  const count = f.writes.length;
  f.clock.now += 10_000;
  f.docs.get("station/current").wishboxOpen = false;
  const repeat = await f.submit("user");
  assert.equal(repeat.deliveryDeadlineAt, NOW + 180_000);
  assert.equal(f.writes.length, count);
  assert.equal(f.docs.get("wishSubmitLimits/user").lastAcceptedAt.toMillis(), NOW);
});

test("Fremde UID oder geänderter Inhalt darf eine ID nicht wiederverwenden", async () => {
  const f = ready();
  await f.submit("user");
  const count = f.writes.length;
  await assert.rejects(f.submit("other"), { code: "already-exists" });
  await assert.rejects(f.submit("user", "wish_1", "Anderer Titel"), { code: "already-exists" });
  assert.equal(f.writes.length, count);
});

test("Rate-Limit gilt je UID für neue IDs; andere UID und exakte Grenze erlaubt", async () => {
  const f = ready();
  await f.submit("user");
  await assert.rejects(f.submit("user", "second"), (error) => error.details.relayCode === "RATE_LIMITED" && error.details.retryAfterSeconds === 30);
  await f.submit("other", "other_wish");
  f.clock.now += 30_000;
  assert.equal((await f.submit("user", "second")).accepted, true);
});

test("Wiederholung nach drei Minuten verwirft pending und öffnet keine neue Frist", async () => {
  const f = ready();
  await f.submit("user");
  f.clock.now += 180_000;
  const result = await f.submit("user");
  assert.equal(result.state, "discarded");
  assert.equal(f.docs.has("pendingWishes/wish_1"), false);
  assert.equal(f.docs.get("users/user/wishStatuses/wish_1").failureReason, "delivery_timeout");
  const count = f.writes.length;
  assert.equal((await f.submit("user")).state, "discarded");
  assert.equal(f.writes.length, count);
});
