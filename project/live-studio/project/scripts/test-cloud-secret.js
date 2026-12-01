"use strict";

const assert = require("node:assert/strict");
const { deriveCloudEncryptionKey, encryptCloudSecret, decryptCloudSecret } = require("../src/cloud-secret");

function main() {
  const password = "nur-ein-testpasswort-!";
  const userId = "firebase-user-test";
  const key = deriveCloudEncryptionKey(password, userId);
  const sameKey = deriveCloudEncryptionKey(password, userId);
  const otherUserKey = deriveCloudEncryptionKey(password, "anderes-konto");
  const original = [{ id: "radio-one", password: "privates-testpasswort" }];
  const envelope = encryptCloudSecret(original, key);

  assert.equal(key.length, 32);
  assert.deepEqual(key, sameKey);
  assert.notDeepEqual(key, otherUserKey);
  assert.deepEqual(decryptCloudSecret(envelope, key), original);
  assert.equal(JSON.stringify(envelope).includes(original[0].password), false);
  assert.throws(() => decryptCloudSecret(envelope, otherUserKey), /Kontopasswort/);
  console.log(JSON.stringify({ passwordNotStoredInEnvelope: true, accountKeyRequired: true, roundTripRestoresServerPassword: true }, null, 2));
}

try { main(); }
catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
