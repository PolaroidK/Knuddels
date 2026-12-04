"use strict";
// Prüft die reine Profilzusammenführung und die DJ-Übergabeschritte des Hauptprozesses
// mit synthetischen Daten ohne Firebase oder Netzwerk.
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  cloudServerPasswordsRequired,
  createCloudProfileSnapshot,
  createLoadedProfileResult,
  mergeCloudProfile,
  storedSettingsFromMerge,
  validateCloudProfileSnapshot,
} = require("../../../src/cloud-profile-data");
const { transitionDjHandover } = require("../../../src/dj-handover-transition");

const djAccess = {
  host: "spcast.example", port: 8443, mountpoint: "/dj07", moderatorId: "07", username: "dj-sieben",
  tls: true, isPublic: true, password: "synthetisches-Testpasswort",
};

function baseSnapshot(extra = {}) {
  const snapshot = createCloudProfileSnapshot("Studio", {}, { theme: "blue", mode: "light", crossfadeSeconds: 4 }, []);
  return validateCloudProfileSnapshot({ ...snapshot, ...extra });
}

const sanitizeMicrophone = (microphone = {}) => ({
  deviceId: typeof microphone.deviceId === "string" ? microphone.deviceId : "system-default",
  volume: Number.isFinite(microphone.volume) ? microphone.volume : 1,
  hotkey: typeof microphone.hotkey === "string" ? microphone.hotkey : "",
});

const localState = {
  profiles: [{ id: "default", name: "MischWerk Radio", host: "lokal.example", port: 80, mountpoint: "/radio",
    username: "lokal", tls: false, isPublic: false, passwordEncrypted: "lokal-verschlüsselt" }],
  activeServerId: "default",
};

test("Zusammenführung ohne Cloudserver behält lokale Profile und übernimmt nur das Mikrofon", () => {
  const snapshot = baseSnapshot();
  const input = { snapshot, current: { microphone: { deviceId: "lokales-gerät", volume: 0.8 } },
    localServerState: structuredClone(localState), sanitizeMicrophone };
  const frozen = structuredClone(input.localServerState);
  const merged = mergeCloudProfile(input);
  assert.deepEqual(merged.serverProfiles, frozen.profiles);
  assert.equal(merged.activeServerId, "default");
  assert.equal(merged.requiresSafeStorage, false);
  assert.equal(merged.pendingPasswords.size, 0);
  assert.equal(merged.microphone.deviceId, "lokales-gerät", "das lokale Aufnahmegerät bleibt erhalten");
  assert.equal(merged.microphone.volume, snapshot.microphone.volume);
  assert.deepEqual(input.localServerState, frozen, "die Eingaben bleiben unverändert");
  assert.deepEqual(storedSettingsFromMerge(merged), {
    serverProfiles: merged.serverProfiles, activeServerId: "default", server: merged.serverProfiles[0], microphone: merged.microphone,
  });
  assert.deepEqual(storedSettingsFromMerge({ serverProfiles: [], activeServerId: "", microphone: merged.microphone }),
    { microphone: merged.microphone });
});

test("Zusammenführung mit DJ-Zugang ersetzt das Standardprofil und meldet das neu zu verschlüsselnde Passwort", () => {
  const merged = mergeCloudProfile({ snapshot: baseSnapshot(), djAccess,
    current: {}, localServerState: structuredClone(localState), sanitizeMicrophone });
  assert.equal(merged.serverProfiles.length, 1);
  assert.deepEqual(merged.serverProfiles[0], { ...localState.profiles[0], host: "spcast.example", port: 8443,
    mountpoint: "/dj07", username: "dj-sieben", tls: true, isPublic: true, passwordEncrypted: "" });
  assert.deepEqual([...merged.pendingPasswords], [[0, "synthetisches-Testpasswort"]]);
  assert.equal(merged.requiresSafeStorage, true);
  const withoutPassword = mergeCloudProfile({ snapshot: baseSnapshot(), djAccess: { ...djAccess, password: "" },
    current: {}, localServerState: structuredClone(localState), sanitizeMicrophone });
  assert.equal(withoutPassword.serverProfiles[0].passwordEncrypted, "lokal-verschlüsselt", "fehlendes Cloudpasswort behält das lokale");
  assert.equal(withoutPassword.requiresSafeStorage, false);
  assert.equal(withoutPassword.pendingPasswords.size, 0);
});

test("Zusätzliche Cloudserver: Passwortprüfung, lokale Übernahme und aktive Auswahl", () => {
  const profiles = [
    { id: "zusatz-a", name: "Zusatz A", host: "a.example", port: 8000, mountpoint: "/a", username: "a", tls: false, isPublic: false, hasPassword: true },
    { id: "zusatz-b", name: "Zusatz B", host: "b.example", port: 8000, mountpoint: "/b", username: "b", tls: false, isPublic: false, hasPassword: true },
  ];
  const secret = { version: 1, iv: "aWk=", tag: "dGFn", ciphertext: "Y2lwaGVydGV4dA==" };
  const snapshot = baseSnapshot({ serverProfiles: profiles, activeServerId: "zusatz-b", encryptedServerPasswords: secret });
  assert.equal(cloudServerPasswordsRequired(snapshot), true);
  assert.equal(cloudServerPasswordsRequired({ ...snapshot, encryptedServerPasswords: null }), false);
  const current = { serverProfiles: [{ id: "zusatz-b", passwordEncrypted: "lokal-b" }] };
  const merged = mergeCloudProfile({ snapshot, current, localServerState: structuredClone(localState),
    cloudPasswords: [{ id: "zusatz-a", password: "pa" }], sanitizeMicrophone });
  assert.deepEqual(merged.serverProfiles.map((profile) => profile.id), ["default", "zusatz-a", "zusatz-b"]);
  assert.deepEqual([...merged.pendingPasswords], [[1, "pa"]]);
  assert.equal(merged.serverProfiles[2].passwordEncrypted, "lokal-b");
  assert.equal(merged.activeServerId, "zusatz-b");
  assert.equal(merged.requiresSafeStorage, true);
  const base = { snapshot, current, localServerState: structuredClone(localState), sanitizeMicrophone };
  assert.throws(() => mergeCloudProfile({ ...base, current: {}, cloudPasswords: [{ id: "zusatz-a", password: "pa" }] }),
    /Für einen Sendeserver fehlt das verschlüsselte Passwort/);
  assert.throws(() => mergeCloudProfile({ ...base, cloudPasswords: [{ id: "fremd", password: "x" }] }),
    /passen nicht zu den Serverprofilen/);
  assert.throws(() => mergeCloudProfile({ ...base, cloudPasswords: [{ id: "zusatz-a" }] }), /Ein verschlüsseltes Sendepasswort/);
  assert.throws(() => mergeCloudProfile({ ...base, cloudPasswords: "kein-array" }), /Sendepasswörter im Cloudprofil sind ungültig/);
  const unknownActive = mergeCloudProfile({ ...base, snapshot: { ...snapshot, activeServerId: "" }, cloudPasswords: [{ id: "zusatz-a", password: "pa" }] });
  assert.equal(unknownActive.activeServerId, "default");
});

test("Antwortform von cloud:load-profile bleibt erhalten", () => {
  const queue = [{ key: "a".repeat(64), kind: "music", title: "T", artist: "I" }];
  const snapshot = baseSnapshot({ queue });
  assert.deepEqual(createLoadedProfileResult(snapshot, new Map([["a".repeat(64), "lokal-1"]])), {
    profileName: "Studio",
    preferences: { theme: "blue", mode: "light", crossfadeSeconds: 4, crossfadeEnabled: true },
    queueEntries: queue,
    queueRestored: true,
    queue: ["lokal-1"],
    unmatchedQueueCount: 0,
  });
});

function fakeControl(states) {
  const calls = [];
  let index = 0;
  return {
    calls,
    async loadHandover() { calls.push(["loadHandover"]); return states[Math.min(index++, states.length - 1)]; },
    async handover(operation, fields) { calls.push(["handover", operation, fields]); },
    async confirmConnected() { calls.push(["confirmConnected"]); },
  };
}

test("DJ-Übergabeschritte: Prüfungen, Aufträge und Fehlertexte", async () => {
  const offer = { requestId: "h1", status: "offered" };
  const readTopic = async () => "Synthetisches Thema";
  await assert.rejects(transitionDjHandover({ control: fakeControl([offer]), readTopic }, null), /Die DJ-Übergabe ist ungültig/);
  await assert.rejects(transitionDjHandover({ control: fakeControl([offer]), readTopic }, { requestId: "x", status: "accepted" }),
    /nicht mehr aktuell/);
  const same = fakeControl([offer]);
  assert.equal(await transitionDjHandover({ control: same, readTopic }, { requestId: "h1", status: "offered" }), offer);
  assert.deepEqual(same.calls, [["loadHandover"]]);
  const accept = fakeControl([offer, { requestId: "h1", status: "accepted" }]);
  assert.deepEqual(await transitionDjHandover({ control: accept, readTopic }, { requestId: "h1", status: "accepted" }),
    { requestId: "h1", status: "accepted" });
  assert.deepEqual(accept.calls, [["loadHandover"], ["handover", "handoverAccept", { handoverId: "h1", topic: "Synthetisches Thema" }], ["loadHandover"]]);
  const outro = fakeControl([offer, offer]);
  await transitionDjHandover({ control: outro, readTopic }, { requestId: "h1", status: "outro" });
  assert.deepEqual(outro.calls[1], ["handover", "handoverOutro", { handoverId: "h1" }]);
  const declined = fakeControl([offer, offer]);
  await transitionDjHandover({ control: declined, readTopic }, { requestId: "h1", status: "declined" });
  assert.deepEqual(declined.calls[1], ["handover", "handoverCancel", { handoverId: "h1" }]);
  const ready = fakeControl([offer, offer]);
  await transitionDjHandover({ control: ready, readTopic }, { requestId: "h1", status: "ready" });
  assert.deepEqual(ready.calls.map((call) => call[0]), ["loadHandover", "confirmConnected", "loadHandover"]);
  await assert.rejects(transitionDjHandover({ control: fakeControl([offer]), readTopic }, { requestId: "h1", status: "outro-complete" }),
    /Das Ende der bisherigen Verbindung wurde noch nicht bestätigt/);
  await assert.rejects(transitionDjHandover({ control: fakeControl([offer]), readTopic }, { requestId: "h1", status: "constructor" }),
    /Dieser Übergabeschritt ist ungültig/);
  const transferred = fakeControl([{ requestId: "h1", status: "intro" }]);
  assert.deepEqual(await transitionDjHandover({ control: transferred, readTopic }, { requestId: "h1", status: "intro" }),
    { requestId: "h1", status: "intro" }, "bereits übernommenes Intro wird nicht erneut übertragen");
  assert.deepEqual(transferred.calls, [["loadHandover"]]);
});
