"use strict";

const { createUserError } = require("./user-errors");

const { normalizeTheme, isCurrentTheme } = require("./color-themes");
const { isValidHotkey } = require("./microphone-hotkey");
const { resolveCloudQueueIds } = require("./cloud-queue-resolution");
const { normalizeDuckingDb, normalizeNoiseReduction } = require("./microphone-settings");

const QUEUE_LIMIT = 1000;
const PROFILE_FIELDS = ["version", "profileName", "updatedAt", "server", "serverProfiles", "activeServerId", "encryptedServerPasswords", "microphone", "preferences", "queue"];
const SERVER_FIELDS = ["host", "port", "mountpoint", "username", "tls", "isPublic", "hasPassword"];
const SERVER_PROFILE_FIELDS = ["id", "name", "host", "port", "mountpoint", "username", "tls", "isPublic", "hasPassword"];
const MICROPHONE_FIELDS = ["volume", "ducking", "duckingDb", "voiceProfile", "hotkey", "noiseReduction"];
const PREFERENCE_FIELDS = ["theme", "mode", "crossfadeSeconds", "crossfadeEnabled"];
const QUEUE_FIELDS = ["key", "kind", "title", "artist"];

function hasOnlyKeys(value, allowed) {
  return value && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).every((key) => allowed.includes(key));
}

function sanitizeCloudPreferences(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) input = {};
  return {
    theme: normalizeTheme(input.theme),
    mode: input.mode === "light" ? "light" : "dark",
    crossfadeSeconds: Number.isFinite(input.crossfadeSeconds)
      ? Math.max(0, Math.min(20, input.crossfadeSeconds))
      : 3,
    crossfadeEnabled: input.crossfadeEnabled !== false,
  };
}

function sanitizeCloudQueue(queue) {
  if (!Array.isArray(queue) || queue.length > QUEUE_LIMIT) throw createUserError("Die Cloud-Warteschlange ist ungültig.");
  return queue.map((entry) => {
    if (!hasOnlyKeys(entry, QUEUE_FIELDS) || !/^[a-f0-9]{64}$/.test(entry.key)
      || !["music", "jingle"].includes(entry.kind)
      || typeof entry.title !== "string" || entry.title.length > 512
      || typeof entry.artist !== "string" || entry.artist.length > 512)
      throw createUserError("Ein Titel in der Cloud-Warteschlange ist ungültig.");
    return { key: entry.key, kind: entry.kind, title: entry.title, artist: entry.artist };
  });
}

function createCloudProfileSnapshot(profileName, stored, preferences, queue, cloudServers = {}) {
  const microphone = stored.microphone || {};
  const serverProfiles = Array.isArray(stored.serverProfiles) ? stored.serverProfiles
    .filter((profile) => profile && profile.id !== "default")
    .slice(0, 20).map((profile) => ({
    id: profile.id,
    name: profile.name,
    host: profile.host,
    port: profile.port,
    mountpoint: profile.mountpoint,
    username: profile.username,
    tls: profile.tls === true,
    isPublic: profile.isPublic === true,
    hasPassword: typeof profile.passwordEncrypted === "string" && profile.passwordEncrypted.length > 0,
  })) : [];
  return {
    version: 1,
    profileName: String(profileName || "Standard").slice(0, 32),
    updatedAt: new Date().toISOString(),
    server: {
      host: "",
      port: 8000,
      mountpoint: "",
      username: "",
      tls: false,
      isPublic: false,
      hasPassword: false,
    },
    serverProfiles,
    activeServerId: typeof cloudServers.activeServerId === "string"
      && cloudServers.activeServerId !== "default"
      && serverProfiles.some((profile) => profile.id === cloudServers.activeServerId)
      ? cloudServers.activeServerId : "",
    encryptedServerPasswords: serverProfiles.length ? cloudServers.encryptedServerPasswords || null : null,
    microphone: {
      volume: Number.isFinite(microphone.volume) ? Math.max(0, Math.min(3, microphone.volume)) : 1,
      ducking: Number.isFinite(microphone.ducking) ? Math.max(0, Math.min(1, microphone.ducking)) : 0.45,
      duckingDb: normalizeDuckingDb(microphone),
      voiceProfile: microphone.voiceProfile === "natural" ? "natural" : "radio",
      noiseReduction: normalizeNoiseReduction(microphone.noiseReduction),
      hotkey: isValidHotkey(microphone.hotkey) ? microphone.hotkey : "",
    },
    preferences: sanitizeCloudPreferences(preferences),
    queue: sanitizeCloudQueue(queue),
  };
}

function validateCloudProfileSnapshot(snapshot) {
  if (!hasOnlyKeys(snapshot, PROFILE_FIELDS) || snapshot.version !== 1
    || typeof snapshot.profileName !== "string" || snapshot.profileName.length > 32
    || typeof snapshot.updatedAt !== "string" || !Number.isFinite(Date.parse(snapshot.updatedAt))
    || !hasOnlyKeys(snapshot.server, SERVER_FIELDS)
    || !hasOnlyKeys(snapshot.microphone, MICROPHONE_FIELDS)
    || !hasOnlyKeys(snapshot.preferences, PREFERENCE_FIELDS))
    throw createUserError("Das gespeicherte Cloudprofil ist ungültig.");
  const server = snapshot.server;
  if (typeof server.host !== "string" || server.host.length > 253 || /[\s/?#@\r\n]/.test(server.host) || server.host.includes("://"))
    throw createUserError("Die Serveradresse im Cloudprofil ist ungültig.");
  if (!Number.isInteger(server.port) || server.port < 1 || server.port > 65535) throw createUserError("Der Serverport im Cloudprofil ist ungültig.");
  if (typeof server.mountpoint !== "string" || (server.mountpoint !== "" && !/^\/[A-Za-z0-9._~!$&'()*+,;=:@%/-]+$/.test(server.mountpoint)))
    throw createUserError("Der Mountpoint im Cloudprofil ist ungültig.");
  if (typeof server.username !== "string" || server.username.length > 128)
    throw createUserError("Der Benutzername im Cloudprofil ist ungültig.");
  if (typeof server.tls !== "boolean" || typeof server.isPublic !== "boolean") throw createUserError("Die Sendereinstellungen im Cloudprofil sind ungültig.");
  if (server.hasPassword !== undefined && typeof server.hasPassword !== "boolean") throw createUserError("Der Passwortstatus des SPCast-Zugangs ist ungültig.");
  if (server.hasPassword === true && (!server.mountpoint || !server.username))
    throw createUserError("Zum gespeicherten SPCast-Passwort fehlen Moderator-ID oder Benutzername.");
  const serverProfiles = snapshot.serverProfiles === undefined ? [] : snapshot.serverProfiles;
  const activeServerId = snapshot.activeServerId === undefined ? "" : snapshot.activeServerId;
  const encryptedServerPasswords = snapshot.encryptedServerPasswords === undefined ? null : snapshot.encryptedServerPasswords;
  if (!Array.isArray(serverProfiles) || serverProfiles.length > 20
    || typeof activeServerId !== "string" || activeServerId.length > 64)
    throw createUserError("Die Serverprofile im Cloudprofil sind ungültig.");
  const serverProfileIds = new Set();
  for (const profile of serverProfiles) {
    if (!hasOnlyKeys(profile, SERVER_PROFILE_FIELDS)
      || typeof profile.id !== "string" || !/^[a-z0-9-]{1,64}$/.test(profile.id)
      || typeof profile.name !== "string" || profile.name.length < 2 || profile.name.length > 48
      || typeof profile.host !== "string" || profile.host.length > 253 || /[\s/?#@\r\n]/.test(profile.host) || profile.host.includes("://")
      || !Number.isInteger(profile.port) || profile.port < 1 || profile.port > 65535
      || typeof profile.mountpoint !== "string" || !/^\/[A-Za-z0-9._~!$&'()*+,;=:@%/-]+$/.test(profile.mountpoint)
      || typeof profile.username !== "string" || !profile.username || profile.username.length > 128
      || typeof profile.tls !== "boolean" || typeof profile.isPublic !== "boolean" || typeof profile.hasPassword !== "boolean")
      throw createUserError("Ein Sendeserver im Cloudprofil ist ungültig.");
    if (serverProfileIds.has(profile.id)) throw createUserError("Die Serverprofilkennungen im Cloudprofil sind doppelt.");
    serverProfileIds.add(profile.id);
  }
  if (activeServerId && !serverProfiles.some((profile) => profile.id === activeServerId))
    throw createUserError("Der aktive Sendeserver im Cloudprofil ist ungültig.");
  if (encryptedServerPasswords !== null) {
    const secret = encryptedServerPasswords;
    if (!hasOnlyKeys(secret, ["version", "iv", "tag", "ciphertext"]) || secret.version !== 1
      || typeof secret.iv !== "string" || secret.iv.length > 64
      || typeof secret.tag !== "string" || secret.tag.length > 64
      || typeof secret.ciphertext !== "string" || secret.ciphertext.length > 100_000)
      throw createUserError("Die verschlüsselten Sendepasswörter im Cloudprofil sind ungültig.");
  }
  if (!Number.isFinite(snapshot.microphone.volume) || snapshot.microphone.volume < 0 || snapshot.microphone.volume > 3
    || !Number.isFinite(snapshot.microphone.ducking) || snapshot.microphone.ducking < 0 || snapshot.microphone.ducking > 1
    || (snapshot.microphone.duckingDb !== undefined && (!Number.isFinite(snapshot.microphone.duckingDb) || snapshot.microphone.duckingDb < -30 || snapshot.microphone.duckingDb > 0))
    || (snapshot.microphone.voiceProfile !== undefined && !["radio", "natural"].includes(snapshot.microphone.voiceProfile))
    || (snapshot.microphone.noiseReduction !== undefined && !["off", "medium", "strong"].includes(snapshot.microphone.noiseReduction))
    || typeof snapshot.microphone.hotkey !== "string"
    || (snapshot.microphone.hotkey !== "" && !isValidHotkey(snapshot.microphone.hotkey)))
    throw createUserError("Die Mikrofoneinstellungen im Cloudprofil sind ungültig.");
  if (!hasOnlyKeys(snapshot.preferences, PREFERENCE_FIELDS)
    // Cloudprofile tragen nur aktuelle Farbwelten; Altnamen werden ausschließlich lokal übersetzt.
    || !isCurrentTheme(snapshot.preferences.theme)
    || !["dark", "light"].includes(snapshot.preferences.mode)
    || (Object.hasOwn(snapshot.preferences, "crossfadeEnabled") && typeof snapshot.preferences.crossfadeEnabled !== "boolean")
    || !Number.isFinite(snapshot.preferences.crossfadeSeconds)
    || snapshot.preferences.crossfadeSeconds < 0 || snapshot.preferences.crossfadeSeconds > 20)
    throw createUserError("Die Darstellung im Cloudprofil ist ungültig.");
  if (snapshot.queue !== undefined && !Array.isArray(snapshot.queue)) throw createUserError("Die Cloud-Warteschlange ist ungültig.");
  sanitizeCloudQueue(snapshot.queue || []);
  return snapshot;
}

function resolveCloudQueue(queue, localIdsByKey) {
  return resolveCloudQueueIds(sanitizeCloudQueue(queue), localIdsByKey);
}

function additionalCloudServerProfiles(snapshot) {
  return (Array.isArray(snapshot.serverProfiles) ? snapshot.serverProfiles : [])
    .filter((profile) => profile.id !== "default");
}

// Gibt an, ob für die Zusammenführung entschlüsselte Sendepasswörter benötigt werden.
function cloudServerPasswordsRequired(snapshot) {
  return Boolean(snapshot.encryptedServerPasswords)
    && additionalCloudServerProfiles(snapshot).some((profile) => profile.hasPassword);
}

function passwordsById(cloudPasswords, additionalCloudProfiles) {
  if (!Array.isArray(cloudPasswords) || cloudPasswords.length > 21)
    throw createUserError("Die verschlüsselten Sendepasswörter im Cloudprofil sind ungültig.");
  const byId = new Map(cloudPasswords.map((entry) => {
    if (!entry || typeof entry.id !== "string" || typeof entry.password !== "string" || entry.password.length > 1024)
      throw createUserError("Ein verschlüsseltes Sendepasswort im Cloudprofil ist ungültig.");
    return [entry.id, entry.password];
  }));
  if (byId.size !== cloudPasswords.length || [...byId.keys()].some((id) => id !== "default"
    && !additionalCloudProfiles.some((profile) => profile.id === id && profile.hasPassword)))
    throw createUserError("Die Sendepasswörter passen nicht zu den Serverprofilen im Cloudprofil.");
  return byId;
}

// Reine Zusammenführung eines Cloudprofils mit dem lokalen Profilstand. Das Standard-Sendeziel
// stammt ausschließlich aus dem geschützten DJ-Zugangsdokument; das Profil selbst enthält leere Serverfelder.
// Ohne Speicher-, Netzwerk- oder Verschlüsselungszugriff: Neu zu verschlüsselnde Klartextpasswörter
// stehen in pendingPasswords (Index in serverProfiles → Passwort) und werden vom Aufrufer
// betriebssystemseitig verschlüsselt, bevor storedSettingsUpdate gespeichert wird.
function mergeCloudProfile({ snapshot, djAccess = null,
  current = {}, localServerState, cloudPasswords = [], sanitizeMicrophone }) {
  const defaultServerPassword = djAccess?.password || "";
  const defaultServer = djAccess ? { ...djAccess, hasPassword: true } : {};
  const additionalCloudProfiles = additionalCloudServerProfiles(snapshot);
  const cloudHasDefaultServer = Boolean(djAccess);
  const localDefaultProfile = localServerState.profiles.find((profile) => profile.id === "default") || {};
  const pendingPasswords = new Map();
  let requiresSafeStorage = false;
  let defaultProfile = localDefaultProfile;
  let defaultPendingPassword;
  let serverProfiles = localServerState.profiles;
  let activeServerId = localServerState.activeServerId;
  if (cloudHasDefaultServer) {
    let passwordEncrypted = "";
    if (defaultServer.hasPassword && defaultServerPassword) {
      requiresSafeStorage = true;
      defaultPendingPassword = defaultServerPassword;
    } else if (defaultServer.hasPassword === true) {
      passwordEncrypted = localDefaultProfile.passwordEncrypted || "";
    }
    defaultProfile = {
      ...localDefaultProfile,
      host: defaultServer.host,
      port: defaultServer.port,
      mountpoint: defaultServer.mountpoint,
      username: defaultServer.username,
      tls: defaultServer.tls,
      isPublic: defaultServer.isPublic,
      passwordEncrypted,
    };
    serverProfiles = [defaultProfile];
    activeServerId = "default";
  }
  if (defaultPendingPassword !== undefined) pendingPasswords.set(0, defaultPendingPassword);
  if (additionalCloudProfiles.length) {
    const byId = passwordsById(cloudPasswords, additionalCloudProfiles);
    requiresSafeStorage = true;
    const nextAdditionalProfiles = additionalCloudProfiles.map((profile, index) => {
      const password = byId.get(profile.id);
      const local = current.serverProfiles?.find((item) => item.id === profile.id)
        || (current.server?.id === profile.id ? current.server : null);
      const passwordEncrypted = local?.passwordEncrypted || "";
      if (password !== undefined) pendingPasswords.set(index + 1, password);
      else if (profile.hasPassword && !passwordEncrypted)
        throw createUserError("Für einen Sendeserver fehlt das verschlüsselte Passwort im Cloudprofil.");
      return { ...profile, passwordEncrypted };
    });
    serverProfiles = [defaultProfile, ...nextAdditionalProfiles];
    activeServerId = serverProfiles.some((profile) => profile.id === snapshot.activeServerId)
      ? snapshot.activeServerId : "default";
  }
  const currentMicrophone = sanitizeMicrophone(current.microphone);
  const microphone = sanitizeMicrophone({ ...snapshot.microphone, deviceId: currentMicrophone.deviceId });
  return { serverProfiles, activeServerId, microphone, pendingPasswords, requiresSafeStorage };
}

// Erzeugt die lokal zu speichernden Einstellungen aus einer Zusammenführung mit fertig verschlüsselten Profilen.
function storedSettingsFromMerge({ serverProfiles, activeServerId, microphone }) {
  if (!serverProfiles.length) return { microphone };
  const active = serverProfiles.find((profile) => profile.id === activeServerId);
  return { serverProfiles, activeServerId, server: active, microphone };
}

// Antwortform von cloud:load-profile; die Warteschlange wird über opake Schlüssel lokal aufgelöst.
function createLoadedProfileResult(snapshot, availableCloudTrackIds) {
  const queue = Array.isArray(snapshot.queue) ? snapshot.queue : [];
  return {
    profileName: typeof snapshot.profileName === "string" ? snapshot.profileName.slice(0, 32) : "Cloudprofil",
    preferences: sanitizeCloudPreferences(snapshot.preferences),
    queueEntries: queue,
    ...resolveCloudQueue(queue, availableCloudTrackIds),
  };
}

module.exports = {
  cloudServerPasswordsRequired,
  createCloudProfileSnapshot,
  createLoadedProfileResult,
  mergeCloudProfile,
  resolveCloudQueue,
  storedSettingsFromMerge,
  sanitizeCloudPreferences,
  validateCloudProfileSnapshot,
};
