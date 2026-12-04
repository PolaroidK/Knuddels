"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  createCloudProfileSnapshot,
  resolveCloudQueue,
  validateCloudProfileSnapshot,
  sanitizeCloudPreferences,
} = require("../../../src/cloud-profile-data");

function main() {
  const queue = [
    { key: "a".repeat(64), kind: "music", title: "Testtitel", artist: "Testinterpret" },
    { key: "b".repeat(64), kind: "jingle", title: "Jingle", artist: "Mischwerk" },
  ];
  const snapshot = createCloudProfileSnapshot("Studio", {
    server: { host: "radio.example", port: 8000, mountpoint: "/stream", username: "source", tls: true, isPublic: false, passwordEncrypted: "OS-verschlüsseltes-Passwort", password: "lokales-Klartext-Testpasswort" },
    microphone: { deviceId: "lokale-audio-device-id", volume: 0.2, ducking: 0.45, hotkey: "F9" },
    library: { musicFolder: "C:\\Private\\Musik", queue: ["lokale-track-id"] },
  }, { theme: "blue", mode: "light", sidebarCollapsed: true, crossfadeSeconds: 12 }, queue);
  validateCloudProfileSnapshot(snapshot);
  assert.equal(snapshot.microphone.noiseReduction, "medium");
  assert.equal(Object.hasOwn(snapshot.preferences, "autoDjOnLive"), false, "Cloudprofile enthalten keinen Auto-DJ-Aus-Schalter mehr");
  for (const field of ["autoDjOnLive", "sidebarCollapsed"]) {
    const outdated = structuredClone(snapshot);
    outdated.preferences[field] = false;
    assert.throws(() => validateCloudProfileSnapshot(outdated), "frühere Darstellungsfelder gelten im Cloudprofil nicht mehr");
  }
  const withPassword = structuredClone(snapshot);
  withPassword.server.password = "synthetisch";
  assert.throws(() => validateCloudProfileSnapshot(withPassword), "das Profil trägt kein SPCast-Passwort");
  const serialized = JSON.stringify(snapshot);
  assert.equal(serialized.includes("OS-verschlüsseltes-Passwort"), false);
  assert.equal(serialized.includes("lokales-Klartext-Testpasswort"), false, "das SPCast-Passwort wird nur im separaten DJ-Zugangsdokument gespeichert");
  assert.equal(serialized.includes("lokale-audio-device-id"), false);
  assert.equal(serialized.includes("C:\\Private\\Musik"), false);
  assert.equal(serialized.includes("lokale-track-id"), false);
  assert.equal(serialized.includes("path"), false);
  const legacyMicrophoneProfile = structuredClone(snapshot);
  delete legacyMicrophoneProfile.microphone.noiseReduction;
  assert.doesNotThrow(() => validateCloudProfileSnapshot(legacyMicrophoneProfile));
  const strongNoiseProfile = createCloudProfileSnapshot("Studio", {
    microphone: { noiseReduction: "strong" },
  }, {}, []);
  assert.equal(strongNoiseProfile.microphone.noiseReduction, "strong");
  assert.throws(() => validateCloudProfileSnapshot({
    ...snapshot,
    microphone: { ...snapshot.microphone, noiseReduction: "extreme" },
  }));

  const encryptedServerProfile = createCloudProfileSnapshot("Studio", {
    server: { host: "radio.example", port: 8000, mountpoint: "/stream", username: "source" },
    serverProfiles: [{
      id: "radio-one", name: "Radio Eins", host: "radio.example", port: 8000,
      mountpoint: "/stream", username: "source", tls: false, isPublic: false,
      passwordEncrypted: "lokal-verschlüsselt",
    }],
  }, {}, [], {
    activeServerId: "radio-one",
    encryptedServerPasswords: { version: 1, iv: "aWk=", tag: "dGFn", ciphertext: "Y2lwaGVydGV4dA==" },
  });
  validateCloudProfileSnapshot(encryptedServerProfile);
  assert.equal(JSON.stringify(encryptedServerProfile).includes("lokal-verschlüsselt"), false);
  assert.equal(encryptedServerProfile.serverProfiles[0].hasPassword, true);

  const builtInExcluded = createCloudProfileSnapshot("Studio", {
    server: { host: "built-in.example", port: 80, mountpoint: "/radio", username: "built-in-user" },
    serverProfiles: [
      { id: "default", name: "Mischwerk Radio", host: "built-in.example", port: 80, mountpoint: "/radio", username: "built-in-user", tls: false, isPublic: false, passwordEncrypted: "bundled-secret" },
      { id: "custom-radio", name: "Zusatzserver", host: "custom.example", port: 8000, mountpoint: "/live", username: "source", tls: true, isPublic: false, passwordEncrypted: "custom-secret" },
    ],
  }, {}, [], { activeServerId: "default", encryptedServerPasswords: null });
  validateCloudProfileSnapshot(builtInExcluded);
  const builtInSerialized = JSON.stringify(builtInExcluded);
  assert.equal(builtInSerialized.includes("Mischwerk Radio"), false);
  assert.equal(builtInSerialized.includes("built-in.example"), false);
  assert.equal(builtInSerialized.includes("built-in-user"), false);
  assert.equal(builtInSerialized.includes("bundled-secret"), false);
  assert.equal(builtInExcluded.activeServerId, "");
  assert.equal(builtInExcluded.encryptedServerPasswords, null);
  assert.deepEqual(builtInExcluded.serverProfiles.map((profile) => profile.id), ["custom-radio"]);
  const onlyBuiltIn = createCloudProfileSnapshot("Studio", {
    serverProfiles: [{ id: "default", name: "Mischwerk Radio", host: "built-in.example", port: 80, mountpoint: "/radio", username: "built-in-user", tls: false, isPublic: false, passwordEncrypted: "bundled-secret" }],
  }, {}, [], { activeServerId: "default", encryptedServerPasswords: { version: 1, iv: "aWk=", tag: "dGFn", ciphertext: "Y2lwaGVydGV4dA==" } });
  validateCloudProfileSnapshot(onlyBuiltIn);
  assert.deepEqual(onlyBuiltIn.serverProfiles, []);
  assert.equal(onlyBuiltIn.encryptedServerPasswords, null);

  const available = new Map([["a".repeat(64), "local-music-id"], ["b".repeat(64), "local-jingle-id"]]);
  assert.deepEqual(resolveCloudQueue(snapshot.queue, available), {
    queueRestored: true,
    queue: ["local-music-id", "local-jingle-id"],
    unmatchedQueueCount: 0,
  });
  const partial = resolveCloudQueue(snapshot.queue, new Map([["a".repeat(64), "local-music-id"]]));
  assert.deepEqual(partial, { queueRestored: false, queue: [], unmatchedQueueCount: 1 });
  assert.throws(() => validateCloudProfileSnapshot({ ...snapshot, server: { ...snapshot.server, passwordEncrypted: "secret" } }));
  assert.throws(() => resolveCloudQueue(Array.from({ length: 1001 }, () => queue[0]), available));

  console.log(JSON.stringify({
    serverPasswordExcluded: true,
    serverPasswordSyncRequiresEncryptedEnvelope: true,
    bundledServerExcludedFromFirebase: true,
    additionalServerProfilesRemainSyncable: true,
    deviceAndFolderPathsExcluded: true,
    queueResolvedByOpaqueKey: true,
    partialQueueRestoreRejected: true,
    unknownCloudFieldsRejected: true,
    queueLimitEnforced: true,
  }, null, 2));
}

test("Das Cloudprofil prüft und bereinigt Warteschlange und Einstellungen", main);
