"use strict";

const { createUserError } = require("./user-errors");

const initialized = new WeakMap();

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function initializeSafeStorage(safeStorage) {
  if (!safeStorage || typeof safeStorage !== "object")
    throw createUserError("Die geschützte Passwortspeicherung ist nicht verfügbar.");
  if (initialized.has(safeStorage)) return initialized.get(safeStorage);

  const pending = (async () => {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      try {
        if (typeof safeStorage.isAsyncEncryptionAvailable === "function"
          && !await safeStorage.isAsyncEncryptionAvailable()) {
          await wait(100 * (attempt + 1));
          continue;
        }
        if (typeof safeStorage.encryptStringAsync !== "function") return;

        const probe = await safeStorage.encryptStringAsync("Mischwerk Safe-Storage-Bereitschaft");
        let result;
        for (let rotationAttempt = 0; rotationAttempt < 3; rotationAttempt += 1) {
          result = await safeStorage.decryptStringAsync(probe);
          if (typeof result === "string") break;
          if (!result || typeof result.result !== "string") break;
          if (result.shouldReEncrypt !== true) break;
        }
        const plain = typeof result === "string" ? result : result?.result;
        if (plain === "Mischwerk Safe-Storage-Bereitschaft") return;
      } catch {
        if (attempt === 3) throw createUserError("Die geschützte Passwortspeicherung konnte nicht initialisiert werden.");
      }
      await wait(100 * (attempt + 1));
    }
    throw createUserError("Die geschützte Passwortspeicherung ist noch nicht bereit. Bitte versuche es erneut.");
  })();
  initialized.set(safeStorage, pending);
  try { await pending; }
  catch (error) {
    initialized.delete(safeStorage);
    throw error;
  }
}

async function decryptSafeStorageString(safeStorage, encrypted) {
  await initializeSafeStorage(safeStorage);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const decrypted = await safeStorage.decryptStringAsync(encrypted);
    if (typeof decrypted === "string") return decrypted;
    if (!decrypted || typeof decrypted.result !== "string")
      throw createUserError("Der geschützte Text konnte nicht entschlüsselt werden.");
    if (decrypted.shouldReEncrypt !== true) return decrypted.result;
  }

  throw createUserError("Der geschützte Text konnte nach der Schlüsselaktualisierung nicht entschlüsselt werden.");
}

module.exports = { decryptSafeStorageString, initializeSafeStorage };
