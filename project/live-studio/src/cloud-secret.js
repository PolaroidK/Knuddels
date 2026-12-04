"use strict";

const { createUserError } = require("./user-errors");

const { createCipheriv, createDecipheriv, pbkdf2Sync, randomBytes } = require("node:crypto");

const KDF_ITERATIONS = 420_000;
const KEY_BYTES = 32;

function deriveCloudEncryptionKey(password, userId) {
  if (typeof password !== "string" || !password || typeof userId !== "string" || !userId)
    throw createUserError("Das Cloudpasswort konnte nicht für die Verschlüsselung verwendet werden.");
  return pbkdf2Sync(password, `mischwerk-cloud-profile-v1:${userId}`, KDF_ITERATIONS, KEY_BYTES, "sha256");
}

function encryptCloudSecret(value, key) {
  if (!Buffer.isBuffer(key) || key.length !== KEY_BYTES) throw createUserError("Der Cloudschlüssel ist ungültig.");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return {
    version: 1,
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    ciphertext: ciphertext.toString("base64"),
  };
}

function decryptCloudSecret(envelope, key) {
  if (!envelope || envelope.version !== 1 || typeof envelope.iv !== "string"
    || typeof envelope.tag !== "string" || typeof envelope.ciphertext !== "string"
    || !Buffer.isBuffer(key) || key.length !== KEY_BYTES)
    throw createUserError("Die verschlüsselten Sendepasswörter im Cloudprofil sind ungültig.");
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(envelope.iv, "base64"));
    decipher.setAuthTag(Buffer.from(envelope.tag, "base64"));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(envelope.ciphertext, "base64")),
      decipher.final(),
    ]).toString("utf8");
    return JSON.parse(plaintext);
  } catch {
    throw createUserError("Das Cloudprofil kann mit diesem Mischwerk-Kontopasswort nicht entschlüsselt werden. Melde dich mit dem bisher verwendeten Passwort an.");
  }
}

module.exports = { deriveCloudEncryptionKey, encryptCloudSecret, decryptCloudSecret };
