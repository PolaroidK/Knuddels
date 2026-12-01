"use strict";

const { createUserError } = require("./user-errors");

const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const {
  decryptSafeStorageString,
  initializeSafeStorage,
} = require("./safe-storage");

function createFirebaseTokenStore({
  userDataPath,
  safeStorage,
  projectId = "",
}) {
  const tokenPath = path.join(userDataPath, "firebase-session.json");
  const cloudKeyPath = path.join(userDataPath, "firebase-cloud-key.json");

  async function save(refreshToken, email = "") {
    if (typeof refreshToken !== "string" || !refreshToken)
      throw createUserError(
        "Firebase-Anmeldung konnte nicht gespeichert werden.",
      );
    if (!(await safeStorage.isAsyncEncryptionAvailable()))
      throw createUserError(
        "Die Mischwerk-Anmeldung kann auf diesem Gerät nicht geschützt gespeichert werden.",
      );
    const temporaryPath = `${tokenPath}.${randomUUID()}.tmp`;
    try {
      await initializeSafeStorage(safeStorage);
      const encrypted = await safeStorage.encryptStringAsync(
        JSON.stringify({
          refreshToken,
          email,
          ...(projectId ? { projectId } : {}),
        }),
      );
      await fs.mkdir(userDataPath, { recursive: true });
      await fs.writeFile(
        temporaryPath,
        JSON.stringify({ version: 1, token: encrypted.toString("base64") }),
        {
          encoding: "utf8",
          mode: 0o600,
        },
      );
      await fs.rename(temporaryPath, tokenPath);
    } catch {
      await fs.rm(temporaryPath, { force: true }).catch(() => {});
      throw createUserError(
        "Die Mischwerk-Anmeldung konnte nicht geschützt gespeichert werden.",
      );
    }
  }

  async function load() {
    let stored;
    try {
      stored = JSON.parse(await fs.readFile(tokenPath, "utf8"));
    } catch (error) {
      if (error.code === "ENOENT") return null;
      throw createUserError(
        "Die gespeicherte Mischwerk-Anmeldung konnte nicht gelesen werden.",
      );
    }
    if (stored?.version !== 1 || typeof stored.token !== "string")
      throw createUserError(
        "Die gespeicherte Mischwerk-Anmeldung ist ungültig.",
      );
    if (!(await safeStorage.isAsyncEncryptionAvailable()))
      throw createUserError(
        "Die gespeicherte Mischwerk-Anmeldung kann auf diesem Gerät nicht entschlüsselt werden.",
      );
    try {
      const decrypted = await decryptSafeStorageString(
        safeStorage,
        Buffer.from(stored.token, "base64"),
      );
      const session = JSON.parse(decrypted);
      // Tokens gelten nur im ursprünglichen Projekt. Altdaten ohne oder mit fremdem projectId
      // verlangen einmalige Anmeldung.
      if (projectId && session.projectId !== projectId) return null;
      if (typeof session.refreshToken !== "string" || !session.refreshToken)
        throw new Error("invalid-token");
      return {
        refreshToken: session.refreshToken,
        email: typeof session.email === "string" ? session.email : "",
      };
    } catch {
      throw createUserError(
        "Die gespeicherte Mischwerk-Anmeldung kann auf diesem Gerät nicht entschlüsselt werden.",
      );
    }
  }

  async function clear() {
    await Promise.all([
      fs.rm(tokenPath, { force: true }),
      fs.rm(cloudKeyPath, { force: true }),
    ]);
  }

  async function saveCloudKey(key) {
    if (!Buffer.isBuffer(key) || key.length !== 32)
      throw createUserError("Der Cloudschlüssel ist ungültig.");
    if (!(await safeStorage.isAsyncEncryptionAvailable()))
      throw createUserError(
        "Der Cloudschlüssel kann auf diesem Gerät nicht geschützt gespeichert werden.",
      );
    const temporaryPath = `${cloudKeyPath}.${randomUUID()}.tmp`;
    try {
      await initializeSafeStorage(safeStorage);
      const encrypted = await safeStorage.encryptStringAsync(
        key.toString("base64"),
      );
      await fs.mkdir(userDataPath, { recursive: true });
      await fs.writeFile(
        temporaryPath,
        JSON.stringify({
          version: 1,
          ...(projectId ? { projectId } : {}),
          key: encrypted.toString("base64"),
        }),
        {
          encoding: "utf8",
          mode: 0o600,
        },
      );
      await fs.rename(temporaryPath, cloudKeyPath);
    } catch {
      await fs.rm(temporaryPath, { force: true }).catch(() => {});
      throw createUserError(
        "Der Cloudschlüssel konnte nicht geschützt gespeichert werden.",
      );
    }
  }

  async function loadCloudKey() {
    let stored;
    try {
      stored = JSON.parse(await fs.readFile(cloudKeyPath, "utf8"));
    } catch (error) {
      if (error.code === "ENOENT") return null;
      throw createUserError(
        "Der lokale Cloudschlüssel konnte nicht gelesen werden.",
      );
    }
    if (stored?.version !== 1 || typeof stored.key !== "string")
      throw createUserError("Der lokale Cloudschlüssel ist ungültig.");
    if (projectId && stored.projectId !== projectId) return null;
    try {
      const decoded = await decryptSafeStorageString(
        safeStorage,
        Buffer.from(stored.key, "base64"),
      );
      const key = Buffer.from(decoded, "base64");
      return key.length === 32 ? key : null;
    } catch {
      throw createUserError(
        "Der lokale Cloudschlüssel kann auf diesem Gerät nicht entschlüsselt werden. Melde dich erneut an.",
      );
    }
  }

  return { save, load, clear, saveCloudKey, loadCloudKey };
}

module.exports = { createFirebaseTokenStore };
