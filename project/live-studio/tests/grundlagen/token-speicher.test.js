"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { createFirebaseTokenStore } = require("../../src/firebase-token-store");
const { decryptSafeStorageString } = require("../../src/safe-storage");

async function main() {
  const userDataPath = await fs.mkdtemp(path.join(os.tmpdir(), "mischwerk-firebase-token-"));
  const token = "test-refresh-token-that-must-not-be-plain-text";
  const email = "radio@example.test";
  let decryptCalls = 0;
  const safeStorage = {
    async isAsyncEncryptionAvailable() { return true; },
    async encryptStringAsync(value) { return Buffer.from(Buffer.from(value, "utf8").toString("base64"), "utf8"); },
    async decryptStringAsync(value) {
      decryptCalls += 1;
      return {
        shouldReEncrypt: decryptCalls === 1,
        result: Buffer.from(value.toString("utf8"), "base64").toString("utf8"),
      };
    },
  };
  try {
    const store = createFirebaseTokenStore({ userDataPath, safeStorage });
    const cloudKey = Buffer.alloc(32, 7);
    assert.equal(await store.load(), null);
    await store.save(token, email);
    await store.saveCloudKey(cloudKey);
    const rawFile = await fs.readFile(path.join(userDataPath, "firebase-session.json"), "utf8");
    assert.equal(rawFile.includes(token), false);
    assert.equal(rawFile.includes(email), false);
    assert.deepEqual(await store.load(), { refreshToken: token, email });
    assert.equal(decryptCalls, 3, "Safe-Storage-Bereitschaft wird vor dem ersten echten Entschlüsseln geprüft.");
    const rawCloudKeyFile = await fs.readFile(path.join(userDataPath, "firebase-cloud-key.json"), "utf8");
    assert.equal(rawCloudKeyFile.includes(cloudKey.toString("base64")), false);
    assert.deepEqual(await store.loadCloudKey(), cloudKey);
    let rotations = 0;
    assert.equal(await decryptSafeStorageString({
      async decryptStringAsync() {
        rotations += 1;
        return { shouldReEncrypt: rotations < 3, result: "sicherer Text" };
      },
    }, Buffer.from("verschlüsselt")), "sicherer Text");
    assert.equal(rotations, 3);
    const migrated = createFirebaseTokenStore({ userDataPath, safeStorage, projectId: "radio-mischwerk" });
    assert.equal(await migrated.load(), null, "Eine ungebundene Altanmeldung wird nicht für das neue Projekt verwendet.");
    assert.equal(await migrated.loadCloudKey(), null, "Ein Schlüssel des alten Kontos gilt nicht für das neue Konto.");
    await migrated.save(token, email);
    await migrated.saveCloudKey(cloudKey);
    assert.deepEqual(await migrated.load(), { refreshToken: token, email });
    assert.deepEqual(await migrated.loadCloudKey(), cloudKey);
    const otherProject = createFirebaseTokenStore({ userDataPath, safeStorage, projectId: "anderes-projekt" });
    assert.equal(await otherProject.load(), null);
    assert.equal(await otherProject.loadCloudKey(), null);
    let availabilityChecks = 0;
    const coldStorage = {
      async isAsyncEncryptionAvailable() { availabilityChecks += 1; return availabilityChecks >= 3; },
      async encryptStringAsync(value) { return Buffer.from(value, "utf8"); },
      async decryptStringAsync(value) {
        const text = value.toString("utf8");
        return { shouldReEncrypt: false, result: text === "Mischwerk Safe-Storage-Bereitschaft" ? text : "wiederhergestellt" };
      },
    };
    assert.equal(await decryptSafeStorageString(coldStorage, Buffer.from("encrypted")), "wiederhergestellt");
    assert.equal(availabilityChecks, 3, "verschlüsselter Inhalt wird erst nach initialisiertem Safe Storage gelesen.");
    await store.clear();
    assert.equal(await store.load(), null);
    assert.equal(await store.loadCloudKey(), null);
    console.log(JSON.stringify({ refreshTokenProtectedAtRest: true, emailProtectedAtRest: true, cloudKeyProtectedAtRest: true, signOutRemovesLocalSession: true }, null, 2));
  } finally {
    await fs.rm(userDataPath, { recursive: true, force: true });
  }
}

test("Der Firebase-Tokenspeicher schützt und erneuert die Anmeldung", main);
