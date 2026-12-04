"use strict";
const { createUserError } = require("./user-errors");
const { randomUUID } = require("node:crypto");
const FIRESTORE_BASE = "https://firestore.googleapis.com/v1/projects";
const MAX_PROFILE_BYTES = 900_000;

function createFirebaseProfileDataClient({
  projectId,
  requireConfiguration,
  requestJson,
  getIdToken,
  getSessionIdentity,
}) {
  function profileUrl(profileId) {
    if (!/^[a-z0-9-]{1,64}$/.test(profileId))
      throw createUserError("Die Profilkennung ist ungültig.");
    const uid = encodeURIComponent(getSessionIdentity()?.uid || "");
    return `${FIRESTORE_BASE}/${encodeURIComponent(projectId)}/databases/(default)/documents/users/${uid}/profiles/${encodeURIComponent(profileId)}`;
  }

  function djAccessUrl() {
    const uid = encodeURIComponent(getSessionIdentity()?.uid || "");
    return `${FIRESTORE_BASE}/${encodeURIComponent(projectId)}/databases/(default)/documents/users/${uid}/profiles/account/djAccess/server`;
  }

  async function saveProfile(profileId, snapshot) {
    requireConfiguration();
    const encoded = JSON.stringify(snapshot);
    if (Buffer.byteLength(encoded, "utf8") > MAX_PROFILE_BYTES)
      throw createUserError(
        "Dieses Profil ist zu groß für die Firebase-Sicherung.",
      );
    const now = new Date().toISOString();
    await requestJson(
      `${profileUrl(profileId)}?updateMask.fieldPaths=payload&updateMask.fieldPaths=updatedAt`,
      {
        method: "PATCH",
        bearerToken: await getIdToken(),
        body: {
          fields: {
            payload: { stringValue: encoded },
            updatedAt: { timestampValue: now },
          },
        },
      },
    );
    return { saved: true, updatedAt: now };
  }

  async function loadProfile(profileId) {
    requireConfiguration();
    let result;
    try {
      result = await requestJson(profileUrl(profileId), {
        method: "GET",
        bearerToken: await getIdToken(),
        contentType: null,
      });
    } catch (error) {
      if (error.status === 404) return null;
      throw error;
    }
    const encoded = result?.fields?.payload?.stringValue;
    if (
      typeof encoded !== "string" ||
      Buffer.byteLength(encoded, "utf8") > MAX_PROFILE_BYTES
    )
      throw createUserError("Die Firebase-Profildaten sind ungültig.");
    try {
      return JSON.parse(encoded);
    } catch {
      throw createUserError(
        "Die Firebase-Profildaten konnten nicht gelesen werden.",
      );
    }
  }

  async function saveDjAccess(access) {
    requireConfiguration();
    const previous = await loadDjAccess();
    if (!previous) throw createUserError("Der zentrale Sendezugang muss zuerst durch den Inhaber in der Verwaltung eingerichtet werden.");
    if (["host", "port", "mountpoint", "tls"].some(key => access[key] !== previous[key])
        || Number(access.moderatorId) !== Number(previous.moderatorId))
      throw createUserError("Das MischWerk-Sendeziel wird ausschließlich durch den Inhaber in der Verwaltung gepflegt.");
    if (access.username === previous.username && access.password === previous.password && access.isPublic === previous.isPublic)
      return { saved: true, unchanged: true };
    const now = new Date().toISOString();
    await requestJson(`${djAccessUrl()}?updateMask.fieldPaths=username&updateMask.fieldPaths=password&updateMask.fieldPaths=isPublic&updateMask.fieldPaths=updatedAt`, {
      method: "PATCH",
      bearerToken: await getIdToken(),
      body: {
        fields: {
          username: { stringValue: access.username },
          password: { stringValue: access.password },
          isPublic: { booleanValue: access.isPublic === true },
          updatedAt: { timestampValue: now },
        },
      },
    });
    return { saved: true, updatedAt: now };
  }

  async function loadDjAccess({ withBinding = false } = {}) {
    requireConfiguration();
    try {
      const result = await requestJson(djAccessUrl(), {
        method: "GET",
        bearerToken: await getIdToken(),
        contentType: null,
      });
      const fields = result?.fields || {};
      const readString = (name) => fields[name]?.stringValue;
      const port = Number(fields.port?.integerValue);
      if (
        typeof readString("host") !== "string" ||
        !Number.isInteger(port) ||
        typeof readString("mountpoint") !== "string" ||
        typeof readString("moderatorId") !== "string" ||
        typeof readString("username") !== "string" ||
        typeof readString("password") !== "string" ||
        typeof fields.tls?.booleanValue !== "boolean" ||
        typeof fields.isPublic?.booleanValue !== "boolean"
      )
        throw createUserError(
          "Das DJ-Zugangsprofil in Firebase ist unvollständig.",
        );
      const access = {
        host: readString("host"),
        port,
        mountpoint: readString("mountpoint"),
        moderatorId: readString("moderatorId"),
        username: readString("username"),
        password: readString("password"),
        tls: fields.tls.booleanValue,
        isPublic: fields.isPublic.booleanValue,
        hasPassword: Boolean(readString("password")),
      };
      if (!withBinding) return access;
      const timestamp = /^(.*T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?Z$/.exec(result.updateTime || "");
      if (!timestamp) throw createUserError("Die Version des zentralen DJ-Zugangs fehlt.");
      const seconds = Date.parse(`${timestamp[1]}Z`) / 1000;
      if (!Number.isSafeInteger(seconds)) throw createUserError("Die Version des zentralen DJ-Zugangs ist ungültig.");
      return { access, targetBindingRevision: `${seconds}:${Number((timestamp[2] || "").padEnd(9, "0"))}` };
    } catch (error) {
      if (error.status === 404) return null;
      throw error;
    }
  }
  return { saveProfile, loadProfile, saveDjAccess, loadDjAccess,
    loadDjAccessBinding: () => loadDjAccess({ withBinding: true }) };
}
module.exports = { createFirebaseProfileDataClient, MAX_PROFILE_BYTES };
