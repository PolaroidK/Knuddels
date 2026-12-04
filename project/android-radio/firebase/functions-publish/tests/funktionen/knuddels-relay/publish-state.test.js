const assert = require("node:assert/strict");
const crypto = require("node:crypto");



const { test } = require("node:test");
const { authenticateRequest } = require("../../../request-auth");

const NOW = 1793996865399;
const KEY = "test-key-not-a-secret";
const NONCE = "AbCdEf0123456789";
const FULL_VECTOR = '{"station":{"wishboxOpen":true,"onAir":false,"moderatorNick":null,"topic":null,"updatedAt":1793996865399},"wishUpdates":[]}';
const VECTORS = [
  ["{}", "0487288b27421657f5979a4beadb8ad1c7431b4fdef43415a4e6acc94cd8e174"],
  [FULL_VECTOR, "ad684ff593903a9b892c0b2190a582c64db8d247cbb354f072ae9638f849d6ac"],
];

function fields(payload = FULL_VECTOR, ts = String(NOW), key = KEY) {
  const sig = crypto.createHmac("sha256", Buffer.from(key, "utf8"))
    .update("v1." + ts + "." + NONCE + "." + payload, "utf8").digest("hex");
  return { payload, ts, nonce: NONCE, sig };
}

function request(body, headers = {}, method = "POST") {
  const normalized = Object.fromEntries(Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]));
  return { body, method, get: (name) => normalized[name.toLowerCase()] };
}

const { fixture, NOW: FIXTURE_NOW } = require("../../../../test-support/relay-fixture.cjs");
assert.equal(FIXTURE_NOW, NOW);
const Timestamp = fixture().Timestamp;

for (const [payload, sig] of VECTORS) {
  test("Verbindlicher HMAC-Testvektor: " + (payload === "{}" ? "leer" : "Sendervertrag"), () => {
    assert.equal(fields(payload).sig, sig);
    assert.equal(authenticateRequest(request({ payload, ts: String(NOW), nonce: NONCE, sig }), KEY, NOW).authenticated, true);
  });
}

const formats = [
  ["geparstes JSON", (body) => request(body, { "content-type": "application/json; charset=utf-8" })],
  ["geparstes Formular", (body) => request(body, { "content-type": "application/x-www-form-urlencoded; charset=UTF-8" })],
  ["rohes JSON", (body) => request(JSON.stringify(body), { "content-type": "application/json" })],
  ["JSON-Buffer", (body) => request(Buffer.from(JSON.stringify(body)), { "content-type": "application/json" })],
  ["rohes Formular", (body) => request(new URLSearchParams(body).toString(), { "content-type": "application/x-www-form-urlencoded" })],
  ["rawBody-Formular", (body) => ({ ...request(undefined, { "content-type": "application/x-www-form-urlencoded" }), rawBody: Buffer.from(new URLSearchParams(body).toString()) })],
];
for (const [name, makeRequest] of formats) {
  test("Gültige signierte Nachricht: " + name, async () => {
    const f = fixture();
    const result = await f.call(makeRequest(fields()));
    assert.equal(result.statusCode, 200);
    assert.equal(result.body.accepted, true);
    assert.equal(f.writes.length, 1);
    assert.equal(f.docs.get("station/current").updatedAt.toMillis(), NOW);
    assert.equal(f.logs.length, 0);
  });
}

test("UTF-8 mit Umlauten, Emoji, Pluszeichen und Formularsonderzeichen bleibt unverändert", async () => {
  const payload = JSON.parse(FULL_VECTOR);
  payload.station.topic = "Grüße 🎧 Café + & = %";
  const serialized = JSON.stringify(payload);
  const f = fixture();
  const result = await f.call(formats[4][1](fields(serialized)));
  assert.equal(result.statusCode, 200);
  assert.equal(f.docs.get("station/current").topic, payload.station.topic);
  const latin1Sig = crypto.createHmac("sha256", KEY).update("v1." + NOW + "." + NONCE + "." + serialized, "latin1").digest("hex");
  const invalid = fixture();
  assert.equal((await invalid.call(request({ ...fields(serialized), sig: latin1Sig }))).statusCode, 401);
  assert.equal(invalid.writes.length, 0);
});

const mutations = [
  ["manipulierte Nutzlast", (data) => { data.payload += " "; }],
  ["falsche Signatur", (data) => { data.sig = "0".repeat(64); }],
  ["Großbuchstaben-Hex", (data) => { data.sig = data.sig.toUpperCase(); }],
  ["Hex mit ungültigem Zeichen", (data) => { data.sig = "g".repeat(64); }],
  ["zu kurze Signatur", (data) => { data.sig = data.sig.slice(1); }],
  ["zu lange Signatur", (data) => { data.sig += "0"; }],
  ["ungültige Nonce", (data) => { data.nonce = "AbCdEf012345678-"; }],
  ["kurze Nonce", (data) => { data.nonce = "abc"; }],
  ["Zahlenzeitstempel", (data) => { data.ts = NOW; }],
  ["ungültiger Zeitstempel", (data) => { data.ts = "NaN"; }],
  ["Zeitstempel mit Leerzeichen", (data) => { data.ts = " " + NOW; }],
  ["zu alter Zeitstempel", (data) => Object.assign(data, fields(FULL_VECTOR, String(NOW - 45001)))],
  ["Zeitstempel zu weit voraus", (data) => Object.assign(data, fields(FULL_VECTOR, String(NOW + 15001)))],
  ["doppelte Formularsignatur als Array", (data) => { data.sig = [data.sig, data.sig]; }],
  ["zu große Nutzlast", (data) => Object.assign(data, fields("x".repeat(256001)))],
];
for (const key of ["payload", "ts", "nonce", "sig"]) {
  mutations.push(["fehlendes Feld " + key, (data) => { delete data[key]; }]);
  mutations.push(["falscher Feldtyp " + key, (data) => { data[key] = {}; }]);
}
for (const [name, mutate] of mutations) {
  test("Auth-Fehler ohne Firestore-Zugriff: " + name, async () => {
    const data = fields();
    mutate(data);
    const f = fixture();
    const result = await f.call(request(data, { "content-type": "application/json" }));
    assert.equal(result.statusCode, 401);
    assert.deepEqual(result.body, { error: "unauthorized" });
    assert.equal(f.transactions, 0);
    assert.equal(f.reads, 0, "Auth-Fehler dürfen keine Firestore-Lesezugriffe auslösen");
    assert.equal(f.writes.length, 0);
    assert.equal(f.logs.length, 1);
  });
}

for (const delta of [-45000, 15000]) {
  test("Inklusive Frischegrenze: " + delta + " ms", async () => {
    const f = fixture();
    assert.equal((await f.call(request(fields(FULL_VECTOR, String(NOW + delta))))).statusCode, 200);
  });
}

test("Doppelte rohe Formularfelder und ungültige JSON-Transportdaten werden abgewiesen", async () => {
  const body = new URLSearchParams(fields()).toString() + "&sig=duplicate";
  for (const req of [request(body, { "content-type": "application/x-www-form-urlencoded" }), request("{", { "content-type": "application/json" }), request([], { "content-type": "application/json" })]) {
    const f = fixture();
    assert.equal((await f.call(req)).statusCode, 401);
    assert.equal(f.transactions, 0);
    assert.equal(f.writes.length, 0);
  }
});

test("Auth-Logs enthalten nur freigegebene Kategorien, Zahlen und Boolesche", async () => {
  const data = { ...fields('{"privat":"Grüße 🎧"}'), sig: "a".repeat(64) };
  const f = fixture();
  await f.call(request(data, { "content-type": "application/x-www-form-urlencoded; boundary=privat; token=privat" }));
  const diagnostic = f.logs[0].diagnostics;
  assert.equal(diagnostic.authMode, "signed");
  assert.equal(diagnostic.requestContentType, "application/x-www-form-urlencoded");
  assert.equal(diagnostic.payloadPresent, true);
  assert.equal(diagnostic.sigPresent, true);
  assert.equal(diagnostic.sigLength, 64);
  assert.equal(diagnostic.tsSkewBucket, "ok");
  const categories = new Set(["authMode", "tsSkewBucket", "requestContentType"]);
  for (const [key, value] of Object.entries(diagnostic)) {
    if (!categories.has(key)) assert.ok(typeof value === "boolean" || typeof value === "number", key);
  }
  const logged = JSON.stringify(f.logs);
  for (const privateValue of [KEY, data.sig, data.payload, data.nonce, data.ts, "privat"]) assert.equal(logged.includes(privateValue), false);
});

test("Bestehender Bearer-Pfad: direktes JSON, Wrapper und unveränderte Fehler", async () => {
  for (const body of [JSON.parse(FULL_VECTOR), { payload: FULL_VECTOR }]) {
    const f = fixture();
    assert.equal((await f.call(request(body, { authorization: "Bearer " + KEY }))).statusCode, 200);
    assert.equal(f.writes.length, 1);
  }
  for (const authorization of ["Bearer wrong", "Basic " + KEY, "Bearer ", "Bearer " + KEY + " "]) {
    const f = fixture();
    assert.equal((await f.call(request(fields(), { authorization }))).statusCode, 401);
    assert.equal(f.transactions, 0, "Ungültiger Bearer darf nicht auf signierten Body zurückfallen");
  }
});

test("Fehlende Authentisierung und GET bleiben gesperrt", async () => {
  const f = fixture();
  assert.equal((await f.call(request(JSON.parse(FULL_VECTOR)))).statusCode, 401);
  assert.equal(f.logs[0].diagnostics.authMode, "none");
  assert.equal((await f.call(request(fields(), {}, "GET"))).statusCode, 405);
  assert.equal(f.transactions, 0);
});

test("Leere/ungültige fachliche Nutzlast: Auth akzeptiert, kein Firestore-Schreibzugriff", async () => {
  const cases = ["{}", "{", "[]", JSON.stringify({ ...JSON.parse(FULL_VECTOR), wishUpdates: [{ submissionId: "bad/id", state: "queued", position: 1 }] }), JSON.stringify({ ...JSON.parse(FULL_VECTOR), wishUpdates: [{ submissionId: "id", state: "queued", position: 0 }] })];
  for (const payload of cases) {
    const f = fixture();
    assert.equal((await f.call(request(fields(payload)))).statusCode, 400);
    assert.equal(f.transactions, 0);
    assert.equal(f.writes.length, 0);
    assert.equal(f.logs.length, 1);
  }
});

test("Realitätsnaher Knuddels-POST: Revisionen und Quittungen, keine Inhaltsprojektion", async () => {
  const scheduleCommandId = "scheduleCommand0001";
  const moderatorCommandId = "moderatorCommand01";
  const f = fixture([
    [`moderatorCommands/${moderatorCommandId}`, { state: "pending" }],
    ["publicSchedules/2026-11-02", { source: "firebase", revision: 4, entries: [] }],
    ["editorialTeam/current", { source: "firebase", revision: 3, moderators: [{ nick: "Otterchen" }], pendingCommandId: moderatorCommandId }],
    ["knuddelsRevisions/schedule-2026-11-02", { revision: 12 }],
  ]);
  const payload = JSON.parse(FULL_VECTOR);
  payload.wishUpdates = [];
  payload.station.ticker = { enabled: true, text: "Heute live bei MischWerk", speed: 48, direction: "left" };
  payload.station.currentSong = "Blue Monday";
  payload.station.currentArtist = "New Order";
  payload.scheduleUpdates = [{ deliberately: "obsolete full schedule export" }];
  payload.teamUpdates = { deliberately: "obsolete roster export" };
  payload.scheduleRevisions = [{ week: "2026-11-02", revision: 12 }];
  payload.moderatorRevision = 7;
  payload.scheduleResults = [{ commandId: scheduleCommandId, state: "applied", revision: 13 }];
  payload.moderatorResults = [{ commandId: moderatorCommandId, state: "rejected", revision: 8 }];

  const result = await f.call(request(fields(JSON.stringify(payload))));
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.accepted, true);
  assert.equal(f.docs.get("station/current").currentSong, undefined);
  assert.equal(f.docs.get("station/current").currentArtist, undefined);
  assert.equal(JSON.stringify(f.docs.get("station/current").ticker), JSON.stringify(payload.station.ticker));
  // Sendeplanquittungen bleiben zulässig, erzeugen aber keine Auftragsbelege mehr.
  assert.equal(f.docs.has("scheduleCommands/" + scheduleCommandId), false);
  assert.deepEqual(result.body.scheduleCommands, []);
  assert.equal(f.docs.get("moderatorCommands/" + moderatorCommandId).state, "rejected");
  assert.equal(f.docs.get("publicSchedules/2026-11-02").revision, 4);
  assert.deepEqual(f.docs.get("publicSchedules/2026-11-02").entries, []);
  assert.equal(f.docs.get("knuddelsRevisions/schedule-2026-11-02").revision, 12);
  assert.equal(f.docs.get("knuddelsRevisions/team").revision, 8);
});

test("Revisionen und abgelehnte Quittungen mit reason und null werden angenommen", async () => {
  const scheduleCommandId = "scheduleCommandNull01";
  const moderatorCommandId = "moderatorCommandNull1";
  const f = fixture([
    [`moderatorCommands/${moderatorCommandId}`, { state: "pending" }],
    ["publicSchedules/2026-11-02", { source: "firebase", revision: 2, entries: [] }],
    ["editorialTeam/current", { source: "firebase", revision: 2, moderators: [], pendingCommandId: moderatorCommandId }],
  ]);
  const payload = JSON.parse(FULL_VECTOR);
  payload.scheduleRevisions = [{ week: "2026-11-02", revision: 18 }];
  payload.moderatorRevision = 9;
  payload.scheduleResults = [{ commandId: scheduleCommandId, state: "rejected", revision: null, reason: "revision_conflict" }];
  payload.moderatorResults = [{ commandId: moderatorCommandId, state: "rejected", revision: null, reason: "business_rule" }];

  const result = await f.call(request(fields(JSON.stringify(payload))));
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.accepted, true);
  assert.equal(f.docs.has("scheduleCommands/" + scheduleCommandId), false);
  assert.equal(f.docs.get("moderatorCommands/" + moderatorCommandId).state, "rejected");
  assert.equal(f.docs.get("moderatorCommands/" + moderatorCommandId).resultRevision, null);
  assert.equal(f.docs.get("knuddelsRevisions/schedule-2026-11-02").revision, 18);
  assert.equal(f.docs.get("knuddelsRevisions/team").revision, 9);
  assert.equal(f.docs.get("station/current").updatedAt.toMillis(), NOW);
});

test("Ältere oder null Revisionen überschreiben keine neueren bekannten Stände", async () => {
  const payload = JSON.parse(FULL_VECTOR);
  payload.scheduleRevisions = [{ week: "2026-11-02", revision: 12 }];
  payload.moderatorRevision = 7;
  payload.scheduleResults = [];
  payload.moderatorResults = [];
  const f = fixture([
    ["knuddelsRevisions/schedule-2026-11-02", { revision: 14, observedAt: Timestamp.now() }],
    ["knuddelsRevisions/team", { revision: 9, observedAt: Timestamp.now() }],
  ]);
  assert.equal((await f.call(request(fields(JSON.stringify(payload))))).statusCode, 200);
  assert.equal(f.docs.get("knuddelsRevisions/schedule-2026-11-02").revision, 14);
  assert.equal(f.docs.get("knuddelsRevisions/team").revision, 9);

  payload.scheduleRevisions = [];
  payload.moderatorRevision = null;
  payload.scheduleResults = [{ commandId: "scheduleKnown0001", state: "rejected", revision: null }];
  payload.moderatorResults = [{ commandId: "moderatorKnown01", state: "rejected", revision: null }];
  const resultWithNulls = fixture([
    ["knuddelsRevisions/schedule-2026-11-02", { revision: 14, observedAt: Timestamp.now() }],
    ["knuddelsRevisions/team", { revision: 9, observedAt: Timestamp.now() }],
  ]);
  assert.equal((await resultWithNulls.call(request(fields(JSON.stringify(payload))))).statusCode, 200);
  assert.equal(resultWithNulls.docs.get("knuddelsRevisions/schedule-2026-11-02").revision, 14);
  assert.equal(resultWithNulls.docs.get("knuddelsRevisions/team").revision, 9);
});

test("Numerische scheduleRevisions und moderatorRevision werden gespeichert", async () => {
  const payload = JSON.parse(FULL_VECTOR);
  payload.scheduleRevisions = [{ week: "2026-11-09", revision: 18 }];
  payload.moderatorRevision = 9;
  payload.scheduleResults = [];
  payload.moderatorResults = [];
  const f = fixture();

  const result = await f.call(request(fields(JSON.stringify(payload))));
  assert.equal(result.statusCode, 200);
  assert.equal(f.docs.get("knuddelsRevisions/schedule-2026-11-09").revision, 18);
  assert.equal(f.docs.get("knuddelsRevisions/team").revision, 9);
});

test("Optionale Revisions- und Ergebnisfelder werden unabhängig und ohne 400 toleriert", async () => {
  const payload = JSON.parse(FULL_VECTOR);
  payload.wishUpdates = [{ submissionId: "known", state: "queued", position: 1 }];
  payload.scheduleRevisions = [null, { week: "2026-11-03", revision: 2 }, { week: "2026-11-02", revision: -1 }];
  payload.moderatorRevision = { revision: 4 };
  payload.scheduleResults = [{ commandId: "invalid", state: "applied", revision: 1, reason: "bad" }];
  payload.moderatorResults = "invalid";
  const f = fixture([["wishOwners/known", { uid: "owner" }]]);

  const result = await f.call(request(fields(JSON.stringify(payload))));
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.accepted, true);
  assert.equal(f.docs.get("users/owner/wishStatuses/known").state, "queued");
  assert.equal(f.docs.get("station/current").updatedAt.toMillis(), NOW);
  assert.equal(f.docs.has("knuddelsRevisions/schedule-2026-11-03"), false);
  assert.equal(f.docs.has("knuddelsRevisions/team"), false);
});

test("Nutzlast-Ablehnungslog nennt nur abgewiesene Bereiche und enthält keine Inhalte", async () => {
  const payload = JSON.parse(FULL_VECTOR);
  payload.station.topic = "privater Sendungstext";
  payload.station.wishboxOpen = "invalid";
  const f = fixture();

  const result = await f.call(request(fields(JSON.stringify(payload))));
  assert.equal(result.statusCode, 400);
  assert.equal(JSON.stringify(f.logs[0].diagnostics), JSON.stringify({ rejectionCode: "invalid_payload", failedChecks: ["station"] }));
  const logged = JSON.stringify(f.logs);
  assert.equal(logged.includes("privater Sendungstext"), false);
  assert.equal(logged.includes(JSON.stringify(payload)), false);
});

test("Fehlerhafte optionale Daten verwerfen weder Senderstatus noch Wunschupdates", async () => {
  const payload = JSON.parse(FULL_VECTOR);
  payload.station.ticker = "ungültiger Lauftext";
  payload.station.currentSong = { title: "kein String" };
  payload.wishUpdates = [{ submissionId: "known", state: "queued", position: 1 }];
  payload.scheduleUpdates = "obsolete malformed data";
  payload.teamUpdates = [{ nick: "ignorieren" }];
  payload.scheduleRevisions = "kaputt";
  payload.moderatorRevision = -1;
  payload.scheduleResults = [{ commandId: "bad" }];
  payload.moderatorResults = null;
  const f = fixture([["wishOwners/known", { uid: "owner" }], ["station/current", {
    updatedAt: Timestamp.fromMillis(NOW - 1), ticker: { enabled: true, text: "Bleibt erhalten", speed: 48, direction: "left" },
  }]]);
  const result = await f.call(request(fields(JSON.stringify(payload))));
  assert.equal(result.statusCode, 200);
  assert.equal(f.docs.get("station/current").updatedAt.toMillis(), NOW);
  assert.equal(f.docs.get("station/current").currentSong, undefined);
  assert.equal(f.docs.get("station/current").ticker.text, "Bleibt erhalten");
  assert.equal(f.docs.get("users/owner/wishStatuses/known").state, "queued");
  assert.equal(f.docs.has("publicSchedules/2026-11-02"), false);
  assert.equal(f.docs.has("publicTeam/current"), false);
});

test("Relay-Antwort enthält Einzelbefehle ohne Rollen-, Konto- oder UID-Felder", async () => {
  const moderatorId = "moderatorCommand02";
  const entryId = "mw_Abcdef0123456789_-XYZabcdefghijklm";
  const f = fixture([
    ["publicSchedules/2026-11-02", { entries: [{ id: entryId, date: "2026-11-07", kind: "live", timing: "fixed", start: "12:00", end: "14:00", moderator: "Otterchen", topic: "Musik und MischWerk-Gefühl" }] }],
    [`moderatorCommands/${moderatorId}`, { commandId: moderatorId, operation: "add", expectedRevision: 4, nick: "Otterchen", state: "pending" }],
    ["editorialTeam/current", { pendingCommandId: moderatorId }],
  ]);
  const result = await f.call(request(fields()));
  assert.equal(result.statusCode, 200);
  assert.deepEqual(result.body.scheduleCommands, []);
  assert.equal(JSON.stringify(result.body.moderatorCommands[0]), JSON.stringify({
    commandId: moderatorId, operation: "add", expectedRevision: 4, nick: "Otterchen",
  }));
  const answer = JSON.stringify(result.body);
  for (const forbidden of ["uid", "requestedBy", "requesterRole", "role", "email"]) {
    assert.equal(answer.includes(forbidden), false);
  }
});

test("Sendeplanquittungen bleiben folgenlos; die Antwort liefert stets eine leere Sendeplanliste", async () => {
  const commandId = "scheduleConflict0001";
  const entryId = "mw_Abcdef0123456789_-XYZabcdefghijklm";
  const schedule = { source: "firebase", revision: 14, entries: [{ id: entryId, date: "2026-11-07", kind: "live", timing: "fixed", start: "12:00", end: "14:00", moderator: "Otterchen", topic: "Thema" }] };
  const f = fixture([["publicSchedules/2026-11-02", schedule]]);
  for (const result of [{ commandId, state: "rejected", revision: 15, reason: "revision_conflict" }, { commandId, state: "applied", revision: 15 }]) {
    const payload = JSON.parse(FULL_VECTOR);
    payload.scheduleResults = [result];
    const response = await f.call(request(fields(JSON.stringify(payload))));
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body.scheduleCommands, []);
  }
  assert.equal([...f.docs.keys()].some(key => key.startsWith("scheduleCommands/") || key.startsWith("scheduleCommandOwners/")), false);
  assert.deepEqual(f.docs.get("publicSchedules/2026-11-02"), schedule);
  assert.equal(f.docs.has("knuddelsRevisions/schedule-2026-11-02"), false);
});

test("Direkter JSON-Sendeplan liefert keine alten Aufträge aus und bleibt bei späten Quittungen unverändert", async () => {
  const commandId = 'scheduleOldJson0001', week = '2026-11-02';
  const current = { source: 'firebase', revision: 7, scheduleDelivery: 'public-json', entries: [], pendingCommandId: commandId, knuddelsSyncState: null };
  const f = fixture([
    [`publicSchedules/${week}`, current],
    [`scheduleCommands/${commandId}`, { commandId, operation: 'delete', week, id: 'mw_oldJsonEntry', state: 'pending', createdAt: Timestamp.now() }],
  ]);
  const first = await f.call(request(fields()));
  assert.equal(first.body.scheduleCommands.length, 0);
  const value = fields();
  const payload = JSON.parse(value.payload);payload.scheduleResults = [{ commandId, state: 'rejected', revision: 9, reason: 'revision_conflict' }];
  const second = await f.call(request(fields(JSON.stringify(payload))));
  assert.equal(second.statusCode, 200);assert.equal(second.body.scheduleCommands.length, 0);
  assert.deepEqual(f.docs.get(`publicSchedules/${week}`), current);
});

test("Moderatoren-Neuversuch bleibt an der ursprünglichen Änderung; anderer Ablehnungsgrund ist endgültig", async () => {
  const commandId = "moderatorConflict0001";
  const f = fixture([
    [`moderatorCommands/${commandId}`, { commandId, changeId: commandId, retryCount: 0, operation: "add", expectedRevision: 8, nick: "Otterchen", state: "pending", createdAt: Timestamp.now() }],
    [`moderatorChanges/${commandId}`, { commandIds: [commandId] }],
    ["editorialTeam/current", { pendingCommandId: commandId, moderators: [{ nick: "Otterchen" }] }],
    ["knuddelsRevisions/team", { revision: 8, observedAt: Timestamp.now() }],
  ]);
  const conflict = JSON.parse(FULL_VECTOR);
  conflict.moderatorResults = [{ commandId, state: "rejected", revision: 9, reason: "revision_conflict" }];
  assert.equal((await f.call(request(fields(JSON.stringify(conflict))))).statusCode, 200);
  const retryId = f.docs.get(`moderatorCommands/${commandId}`).retryCommandId;
  assert.ok(retryId && retryId !== commandId);
  assert.equal(f.docs.get(`moderatorCommands/${retryId}`).changeId, commandId);
  assert.equal(f.docs.get(`moderatorCommands/${retryId}`).retryCount, 1);
  assert.equal(f.docs.get(`moderatorCommands/${retryId}`).expectedRevision, 9);

  const rejected = JSON.parse(FULL_VECTOR);
  rejected.moderatorResults = [{ commandId: retryId, state: "rejected", revision: 10, reason: "business_rule" }];
  assert.equal((await f.call(request(fields(JSON.stringify(rejected))))).statusCode, 200);
  assert.equal(f.docs.get(`moderatorCommands/${retryId}`).state, "rejected");
  assert.equal((await f.call(request(fields()))).body.moderatorCommands.length, 0);
});

test("Veralteter oder unplausibel zukünftiger Senderzustand schreibt nichts", async () => {
  for (const updatedAt of [NOW - 45001, NOW + 30001]) {
    const payload = JSON.parse(FULL_VECTOR);
    payload.station.updatedAt = updatedAt;
    const f = fixture();
    assert.equal((await f.call(request(fields(JSON.stringify(payload))))).statusCode, 409);
    assert.equal(f.transactions, 0);
    assert.equal(f.writes.length, 0);
  }
});

test("Wunschstatus und Senderzustand werden gemeinsam atomar aktualisiert", async () => {
  const f = fixture([["wishOwners/known", { uid: "owner" }]]);
  const payload = JSON.parse(FULL_VECTOR);
  payload.wishUpdates = [{ submissionId: "known", state: "done", position: 2 }, { submissionId: "unknown", state: "queued", position: 3 }];
  assert.equal((await f.call(request(fields(JSON.stringify(payload))))).statusCode, 200);
  assert.deepEqual(f.writes.slice(0,4).map(write => write.path), ['station/current', 'users/owner/wishStatuses/known', 'wishOwners/known', `liveStudioWishOutbox/${NOW}`],
    'Outbox-Ereignis wird atomar mit den Sender-/Wunschdaten angelegt');
  assert.equal(f.writes.length, 8, 'Vor HTTP 200 sind zusätzlich beide Projektionen, Änderungssignal und Ereignisbeleg dauerhaft übernommen');
  const status = f.docs.get("users/owner/wishStatuses/known");
  assert.equal(status.state, "done");
  assert.equal(status.position, null);
  assert.equal(status.expiresAt.toMillis(), NOW + 7 * 24 * 60 * 60 * 1000);
  const writeCount = f.writes.length;
  assert.equal((await f.call(request(fields(JSON.stringify(payload))))).statusCode, 200);
  assert.equal(f.writes.length, writeCount, "Replay darf auch Wunschstatus/TTL nicht erneut schreiben");
});

test("Ältere Projektion kann neueren Zustand und Wunschstatus nicht überschreiben", async () => {
  const f = fixture([["station/current", { updatedAt: Timestamp.fromMillis(NOW + 1) }]]);
  assert.equal((await f.call(request(fields()))).statusCode, 409);
  assert.equal(f.writes.length, 0);
  assert.equal(f.docs.get("station/current").updatedAt.toMillis(), NOW + 1);
});

test("Bei konkurrierender Änderung prüft der Transaktions-Neuversuch den Zeitstempel erneut", async () => {
  const f = fixture([], NOW + 1);
  assert.equal((await f.call(request(fields()))).statusCode, 409);
  assert.equal(f.attempts, 2);
  assert.equal(f.writes.length, 0);
  assert.equal(f.docs.get("station/current").updatedAt.toMillis(), NOW + 1);
});
