const assert = require("node:assert/strict");
const { beforeEach, after, test } = require("node:test");
const localRequire = require("node:module").createRequire(require("node:path").resolve(__dirname, "../../../../firebase/functions/package.json"));
const admin = localRequire("firebase-admin/app");
const firestore = localRequire("firebase-admin/firestore");
const { loadHandlers, NOW, signedRequest, projection } = require("../../../../firebase/test-support/relay-fixture.cjs");

const project = process.env.GCLOUD_PROJECT;
assert.match(process.env.FIRESTORE_EMULATOR_HOST || "", /^(127\.0\.0\.1|localhost):\d+$/);
assert.match(project || "", /^demo-/, "Nur ein Demoprojekt der Emulatoren ist zulässig");
const app = admin.initializeApp({ projectId: project }, "wish-return-integration");
const db = firestore.getFirestore(app);
const clock = { now: NOW };
let api;

beforeEach(async () => {
  const result = await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${project}/databases/(default)/documents`, { method: "DELETE" });
  assert.equal(result.status, 200);
  clock.now = NOW;
  // Echte Firestore-Transaktionen; nur Function-Wrapper, Auth-Kontext und Uhr sind isoliert.
  const fixedFirestore = { ...firestore, Timestamp: { fromMillis: firestore.Timestamp.fromMillis, now: () => firestore.Timestamp.fromMillis(clock.now) } };
  const transactionDb = {
    doc: db.doc.bind(db), collection: db.collection.bind(db),
    // Das SDK prüft instanceof Promise; VM-Promises in die echte Node-Realm überführen.
    runTransaction: (callback) => db.runTransaction(async (transaction) => await callback(transaction)),
  };
  api = loadHandlers(transactionDb, fixedFirestore, clock);
  await db.doc("station/current").set({ wishboxOpen: true, updatedAt: firestore.Timestamp.fromMillis(NOW - 1) });
});
after(async () => { await db.terminate(); await admin.deleteApp(app); });

function post(wishUpdates = []) {
  return api.call(signedRequest(projection(clock.now, wishUpdates), clock.now));
}

test("Emulator: Wunsch überlebt Antwortverlust, Quittung beendet Lieferung und Position rückt vor", async () => {
  assert.equal((await api.submit("owner", "android_1", "Titel 🎧", "Grüße")).state, "pending");
  const first = await post();
  assert.deepEqual(first.body.wishes, [{ submissionId: "android_1", text: "Titel 🎧", displayName: "Grüße" }]);
  const beforeReplay = (await db.doc("station/current").get()).updateTime.toMillis();
  assert.deepEqual((await post()).body.wishes, first.body.wishes);
  assert.equal((await db.doc("station/current").get()).updateTime.toMillis(), beforeReplay);
  clock.now++;
  assert.deepEqual((await post([{ submissionId: "android_1", state: "queued", position: 2 }])).body.wishes, []);
  assert.equal((await db.doc("pendingWishes/android_1").get()).exists, false);
  clock.now++;
  await post([{ submissionId: "android_1", state: "queued", position: 1 }]);
  assert.equal((await db.doc("users/owner/wishStatuses/android_1").get()).data().position, 1);
});

test("Emulator: höchstens zehn älteste pending, nicht bereits quittierte Aufträge", async () => {
  for (let i = 0; i < 12; i++) {
    clock.now = NOW + i;
    await api.submit("user_" + i, "id_" + String(i).padStart(2, "0"));
  }
  const result = await post();
  assert.equal(result.body.wishes.length, 10);
  assert.deepEqual(result.body.wishes.map((item) => item.submissionId), Array.from({ length: 10 }, (_, i) => "id_" + String(i).padStart(2, "0")));
});

test("Emulator: drei Minuten ohne Quittung werden discarded, spätes queued öffnet nicht erneut", async () => {
  await api.submit("owner");
  clock.now += 180_000;
  assert.deepEqual((await post()).body.wishes, []);
  let status = (await db.doc("users/owner/wishStatuses/wish_1").get()).data();
  assert.equal(status.state, "discarded");
  assert.equal(status.failureReason, "delivery_timeout");
  assert.equal(status.expiresAt.toMillis(), clock.now + 7 * 86400_000);
  clock.now++;
  await post([{ submissionId: "wish_1", state: "queued", position: 1 }]);
  status = (await db.doc("users/owner/wishStatuses/wish_1").get()).data();
  assert.equal(status.state, "discarded");
});

test("Emulator: ungültige und ältere POSTs geben niemals Wünsche aus", async () => {
  await api.submit("owner");
  const invalid = signedRequest(projection(clock.now), clock.now);
  invalid.body.sig = "0".repeat(64);
  for (const [request, code] of [[invalid, 401], [signedRequest({}, clock.now), 400], [signedRequest(projection(NOW - 2), clock.now), 409]]) {
    const result = await api.call(request);
    assert.equal(result.statusCode, code);
    assert.equal(Object.hasOwn(result.body, "wishes"), false);
  }
  assert.equal((await db.doc("pendingWishes/wish_1").get()).exists, true);
});

test("Emulator: konkurrierende Wiederholungen bleiben genau ein Auftrag", async () => {
  const result = await Promise.all([api.submit("owner"), api.submit("owner")]);
  assert.ok(result.every((item) => item.accepted));
  assert.equal((await db.collection("pendingWishes").get()).size, 1);
  assert.equal((await db.collection("wishOwners").get()).size, 1);
});

test("Emulator: Rate-Limit verhindert konkurrierende neue IDs derselben UID", async () => {
  const result = await Promise.allSettled([api.submit("owner", "one"), api.submit("owner", "two")]);
  assert.equal(result.filter((item) => item.status === "fulfilled").length, 1);
  assert.equal(result.find((item) => item.status === "rejected").reason.details.relayCode, "RATE_LIMITED");
  assert.equal((await db.collection("pendingWishes").get()).size, 1);
});

test("Emulator: geschlossene Box schreibt weder Auftrag noch UID-Zuordnung", async () => {
  await db.doc("station/current").update({ wishboxOpen: false });
  await assert.rejects(api.submit("owner"), (error) => error.details.relayCode === "CLOSED");
  assert.equal((await db.collection("pendingWishes").get()).empty, true);
  assert.equal((await db.collection("wishOwners").get()).empty, true);
});
