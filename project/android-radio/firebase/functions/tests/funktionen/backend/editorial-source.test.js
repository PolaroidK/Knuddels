const assert = require("node:assert/strict");
const { test } = require("node:test");
const { fixture, NOW, signedRequest, projection } = require("../../../../test-support/relay-fixture.cjs");

const editor = { uid: "test-scheduleEditor", token: { email_verified: true } };
const admin = { uid: "test-admin", token: { email_verified: true } };
const deniedCalls = [
  ["anonyme Android-UID", { uid: "android-anonymous", token: {} }, "unauthenticated"],
  ["fremde UID", { uid: "outside-allowlist", token: { email_verified: true } }, "permission-denied"],
  ["Konto mit nicht autorisiertem Rollen-Claim", { uid: "no-editor-access", token: { email_verified: true, role: "admin" } }, "permission-denied"],
];

function revision(f, value) {
  return { revision: value, observedAt: f.Timestamp.fromMillis(NOW) };
}

test("Admin hat beide Bereiche, Sendeplan-Redaktion ausschließlich Sendeplanrechte", async () => {
  const f = fixture();
  for (const [auth, schedule, moderators] of [[admin, true, true], [editor, true, false]]) {
    assert.equal((await f.handlers.getScheduleEditorAccess({ auth })).allowed, schedule);
    assert.equal((await f.handlers.getModeratorEditorAccess({ auth })).allowed, moderators);
  }
  for (const auth of [
    { ...admin, token: { email_verified: false } },
    { ...editor, token: { email_verified: false } },
    { uid: "outside-allowlist", token: { email_verified: true, role: "admin" } },
  ]) {
    assert.equal((await f.handlers.getScheduleEditorAccess({ auth })).allowed, false);
    assert.equal((await f.handlers.getModeratorEditorAccess({ auth })).allowed, false);
  }
  assert.equal(f.reads, 0);
  assert.equal(f.writes.length, 0);
});

for (const operation of ["add", "remove"]) {
  test(`Sendeplan-Redaktion darf Moderatoren nicht ${operation === "add" ? "hinzufügen" : "entfernen"}`, async () => {
    const f = fixture([["editorialTeam/current", { revision: 1, moderators: [{ nick: "Beispielmoderation" }] }]]);
    await assert.rejects(f.handlers.submitModeratorChange({
      auth: { ...editor, token: { email_verified: true, role: "admin" } },
      data: { commandId: "scheduleOnlyTeamDenied", operation, expectedRevision: 1, nick: "Beispielmoderation" },
    }), error => error.code === "permission-denied");
    assert.equal(f.reads, 0);
    assert.equal(f.writes.length, 0);
  });
}

test("Sendeplan-Redaktion erhält auch keinen Zugriff auf Moderatoren-Auftragsstatus", async () => {
  const f = fixture();
  await assert.rejects(f.handlers.getModeratorChangeStatus({
    auth: editor, data: { commandId: "moderatorCommand0001" },
  }), error => error.code === "permission-denied");
  assert.equal(f.reads, 0);
  assert.equal(f.writes.length, 0);
});

test("Nicht bestätigte Konten erhalten auch mit zulässiger UID keine Schreibrechte", async () => {
  const f = fixture();
  for (const auth of [admin, editor]) {
    await assert.rejects(f.handlers.submitScheduleChange({ auth: { ...auth, token: { email_verified: false } }, data: {} }),
      error => error.code === "unauthenticated");
    await assert.rejects(f.handlers.submitModeratorChange({ auth: { ...auth, token: { email_verified: false } }, data: {} }),
      error => error.code === "unauthenticated");
  }
  assert.equal(f.reads, 0);
  assert.equal(f.writes.length, 0);
});

test("Admin behält zusätzlich die Schreibrechte am Sendeplan", async () => {
  const f = fixture();
  f.docs.set("knuddelsRevisions/schedule-2026-11-02", revision(f, 14));
  const result = await f.handlers.submitScheduleChange({ auth: admin,
    data: { commandId: "adminScheduleCommand1", operation: "save", week: "2026-11-02", expectedRevision: 0,
      entry: { date: "2026-11-07", kind: "live", timing: "fixed", start: "12:00", end: "14:00", nick: "Beispielmoderation", topic: "Musik" } },
  });
  assert.equal(result.state, "applied");
  assert.equal(f.docs.get("scheduleCommandOwners/adminScheduleCommand1").uid, admin.uid);
});

for (const [name, auth, expectedCode] of deniedCalls) {
  test(`Sendeplanänderung weist ${name} vor jedem Schreibzugriff ab`, async () => {
    const f = fixture();
    f.docs.set("knuddelsRevisions/schedule-2026-11-02", revision(f, 14));
    await assert.rejects(f.handlers.submitScheduleChange({
      auth,
      data: { commandId: "scheduleDenied0001", operation: "save", week: "2026-11-02", expectedRevision: 0,
        entry: { date: "2026-11-07", kind: "live", timing: "fixed", start: "12:00", end: "14:00", nick: "Otterchen", topic: "Thema" } },
    }), (error) => error.code === expectedCode);
    assert.equal(f.docs.has("scheduleCommands/scheduleDenied0001"), false);
    assert.equal(f.docs.has("scheduleCommandOwners/scheduleDenied0001"), false);
    assert.equal(f.writes.length, 0);
  });

  test(`Teamänderung weist ${name} vor jedem Schreibzugriff ab`, async () => {
    const f = fixture();
    f.docs.set("knuddelsRevisions/team", revision(f, 8));
    await assert.rejects(f.handlers.submitModeratorChange({
      auth,
      data: { commandId: "moderatorDenied001", operation: "add", expectedRevision: 0, nick: "Otterchen" },
    }), (error) => error.code === expectedCode);
    assert.equal(f.docs.has("moderatorCommands/moderatorDenied001"), false);
    assert.equal(f.docs.has("moderatorCommandOwners/moderatorDenied001"), false);
    assert.equal(f.writes.length, 0);
  });
}

test("Moderatorenänderung pflegt die Firebase-Teamquelle und erstellt einen Einzelbefehl", async () => {
  const f = fixture([["editorialTeam/current", { source: "firebase", revision: 2, moderators: [{ nick: "Polaroid" }], profileRevision: 0, contentRevision: 0, profiles: [] }]]);
  f.docs.set("knuddelsRevisions/team", revision(f, 8));
  const response = await f.handlers.submitModeratorChange({
    auth: admin,
    data: { commandId: "moderatorCommand0001", operation: "add", expectedRevision: 2, nick: "Otterchen" },
  });
  assert.equal(response.state, "pending");
  assert.equal(response.firebaseRevision, 3);
  assert.equal(f.docs.get("moderatorCommands/moderatorCommand0001").expectedRevision, 8);
  assert.equal("uid" in f.docs.get("moderatorCommands/moderatorCommand0001"), false);
  assert.equal("requestedBy" in f.docs.get("moderatorCommands/moderatorCommand0001"), false);
  assert.equal("requesterRole" in f.docs.get("moderatorCommands/moderatorCommand0001"), false);
  assert.equal(f.docs.get("moderatorCommandOwners/moderatorCommand0001").uid, admin.uid);
  assert.equal(JSON.stringify(f.docs.get("editorialTeam/current").moderators), JSON.stringify([{ nick: "Polaroid" }, { nick: "Otterchen" }]));
  assert.equal(f.docs.get("editorialTeam/current").source, "firebase");
  assert.equal(f.docs.has("publicTeam/current"), false);
});
