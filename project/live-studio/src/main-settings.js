"use strict";
const { createUserError } = require("./user-errors");
const { app, safeStorage } = require("electron");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const {
  decryptSafeStorageString,
  initializeSafeStorage,
} = require("./safe-storage");
const {
  validateBundledServerDefault,
  reconcileServerProfiles,
} = require("./server-default-profile");
const { mountpointForModeratorId } = require("./spcast-access");
const { isValidHotkey } = require("./microphone-hotkey");
const {
  normalizeDuckingDb,
  normalizeNoiseReduction,
} = require("./microphone-settings");

// Zuständigkeit: settings. Zustand bleibt in dieser Programminstanz.
function createSettingsRuntime(dependencies) {
  function sanitizeServerSettings(server = {}) {
    return {
      host: typeof server.host === "string" ? server.host : "",
      port: Number.isInteger(server.port) ? server.port : 8000,
      mountpoint:
        typeof server.mountpoint === "string" ? server.mountpoint : "/stream",
      username:
        typeof server.username === "string" ? server.username : "source",
      tls: server.tls === true,
      isPublic: server.isPublic === true,
      bitrateKbps: [
        32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320,
      ].includes(server.bitrateKbps)
        ? server.bitrateKbps
        : 128,
      hasPassword:
        typeof server.passwordEncrypted === "string" &&
        server.passwordEncrypted.length > 0,
    };
  }

  function sanitizeServerProfile(profile = {}) {
    return {
      id: typeof profile.id === "string" ? profile.id : "",
      name: typeof profile.name === "string" ? profile.name : "Sendeserver",
      isBuiltIn: profile.id === "default",
      ...sanitizeServerSettings(profile),
    };
  }

  async function loadBundledServerDefault() {
    const defaultPath = app.isPackaged
      ? path.join(process.resourcesPath, "server-default.json")
      : path.join(__dirname, "..", "assets", "server-default.json");
    try {
      return validateBundledServerDefault(
        JSON.parse(await fs.readFile(defaultPath, "utf8")),
      );
    } catch {
      throw createUserError(
        "Die öffentliche SPCast-Sendervorgabe fehlt oder ist ungültig. Bitte installiere MischWerk Live Studio erneut.",
      );
    }
  }

  async function ensureServerProfiles(stored) {
    const bundled = await loadBundledServerDefault();
    const { profiles, activeServerId, changed } = reconcileServerProfiles(
      stored,
      bundled,
    );
    const active = profiles.find((profile) => profile.id === activeServerId);
    if (changed)
      await dependencies.profiles.saveStoredSettings({
        serverProfiles: profiles,
        activeServerId,
        server: active,
      });
    return { profiles, activeServerId };
  }

  function validateServerProfile(server = {}) {
    const profile = sanitizeServerSettings(server);
    if (
      !profile.host ||
      /[\s/?#@\r\n]/.test(profile.host) ||
      profile.host.includes("://")
    )
      throw createUserError("Die gespeicherte Serveradresse ist ungültig.");
    if (
      !Number.isInteger(profile.port) ||
      profile.port < 1 ||
      profile.port > 65535
    )
      throw createUserError("Der gespeicherte Serverport ist ungültig.");
    if (!/^\/[A-Za-z0-9._~!$&'()*+,;=:@%/-]+$/.test(profile.mountpoint))
      throw createUserError("Der gespeicherte Mountpoint ist ungültig.");
    if (!profile.username || profile.username.length > 128)
      throw createUserError("Der gespeicherte Benutzername ist ungültig.");
    return profile;
  }

  function sanitizeMicrophoneSettings(microphone = {}) {
    return {
      deviceId:
        typeof microphone.deviceId === "string"
          ? microphone.deviceId
          : "system-default",
      volume: Number.isFinite(microphone.volume)
        ? Math.max(0.5, Math.min(2, microphone.volume))
        : 1,
      ducking: Number.isFinite(microphone.ducking)
        ? Math.max(0, Math.min(1, microphone.ducking))
        : 0.45,
      duckingDb: normalizeDuckingDb(microphone),
      voiceProfile: microphone.voiceProfile === "natural" ? "natural" : "radio",
      noiseReduction: normalizeNoiseReduction(microphone.noiseReduction),
      hotkey: isValidHotkey(microphone.hotkey) ? microphone.hotkey : "",
    };
  }

  function prepare() {}
  function connect() {
    dependencies.core.ipcMain.handle("settings:load-server", async () => {
      const stored = await dependencies.profiles.readStoredSettings();
      const { profiles, activeServerId } = await ensureServerProfiles(stored);
      return { activeServerId, profiles: profiles.map(sanitizeServerProfile) };
    });
    dependencies.core.ipcMain.handle(
      "settings:select-server",
      async (_event, id) => {
        const stored = await dependencies.profiles.readStoredSettings();
        const { profiles } = await ensureServerProfiles(stored);
        const selected = profiles.find((profile) => profile.id === id);
        if (!selected)
          throw createUserError("Dieses Serverprofil wurde nicht gefunden.");
        await dependencies.profiles.saveStoredSettings({
          activeServerId: selected.id,
          server: selected,
        });
        return {
          activeServerId: selected.id,
          profiles: profiles.map(sanitizeServerProfile),
        };
      },
    );
    dependencies.core.ipcMain.handle(
      "settings:reveal-server-password",
      async (_event, id) => {
        const stored = await dependencies.profiles.readStoredSettings();
        const { profiles, activeServerId } = await ensureServerProfiles(stored);
        const selected = profiles.find(
          (profile) => profile.id === id && profile.id === activeServerId,
        );
        if (!selected)
          throw createUserError(
            "Nur das Passwort des ausgewählten Sendezugangs kann angezeigt werden.",
          );
        if (!selected.passwordEncrypted) return { password: "" };
        try {
          const password = await decryptSafeStorageString(
            safeStorage,
            Buffer.from(selected.passwordEncrypted, "base64"),
          );
          return { password };
        } catch {
          throw createUserError(
            "Das gespeicherte Passwort kann nicht angezeigt werden. Bitte trage es erneut ein.",
          );
        }
      },
    );
    dependencies.core.ipcMain.handle("settings:load-microphone", async () => {
      const stored = await dependencies.profiles.readStoredSettings();
      dependencies.profiles.microphoneConfiguration =
        sanitizeMicrophoneSettings(stored.microphone);
      dependencies.profiles.microphoneConfigurationProfile =
        dependencies.profiles.activeProfileId;
      return dependencies.profiles.microphoneConfiguration;
    });
    dependencies.core.ipcMain.handle(
      "settings:save-microphone",
      async (_event, input) => {
        if (!input || typeof input !== "object")
          throw createUserError("Ungültige Mikrofoneinstellungen.");
        const deviceId =
          typeof input.deviceId === "string" ? input.deviceId.trim() : "";
        if (deviceId.length > 1024)
          throw createUserError("Die Geräteauswahl ist ungültig.");
        const microphone = sanitizeMicrophoneSettings({
          deviceId,
          volume: Number(input.volume),
          ducking: Number(input.ducking),
          duckingDb: input.duckingDb,
          voiceProfile: input.voiceProfile,
          hotkey: input.hotkey,
          noiseReduction: input.noiseReduction,
        });
        await dependencies.profiles.saveStoredSettings({ microphone });
        dependencies.profiles.microphoneConfiguration = microphone;
        dependencies.profiles.microphoneConfigurationProfile =
          dependencies.profiles.activeProfileId;
        if (dependencies.engine.audioEngine) {
          await dependencies.engine.sendAudioCommand({
            action: "microphone-hotkey",
            hotkey: microphone.hotkey,
          });
          if (microphone.deviceId)
            await dependencies.engine.sendAudioCommand({
              action: "microphone-prepare",
              ...microphone,
            });
          else
            await dependencies.engine.sendAudioCommand({
              action: "microphone-release",
            });
        }
        return microphone;
      },
    );
    dependencies.core.ipcMain.handle(
      "settings:save-server",
      async (_event, input) => {
        if (!input || typeof input !== "object")
          throw createUserError("Ungültige Servereinstellungen.");
        const host = typeof input.host === "string" ? input.host.trim() : "";
        const port = Number(input.port);
        const mountpointValue =
          typeof input.mountpoint === "string" ? input.mountpoint.trim() : "";
        const mountpoint =
          input.id === "default"
            ? mountpointForModeratorId(input.moderatorId)
            : mountpointValue.startsWith("/")
              ? mountpointValue
              : `/${mountpointValue}`;
        const username =
          typeof input.username === "string" ? input.username.trim() : "";
        const password =
          typeof input.password === "string" ? input.password : "";
        const name = typeof input.name === "string" ? input.name.trim() : "";

        if (!host || /[\s/?#@\r\n]/.test(host) || host.includes("://"))
          throw createUserError(
            "Gib eine Serveradresse ohne http:// oder https:// ein.",
          );
        if (!Number.isInteger(port) || port < 1 || port > 65535)
          throw createUserError("Der Port muss zwischen 1 und 65535 liegen.");
        if (!/^\/[A-Za-z0-9._~!$&'()*+,;=:@%/-]+$/.test(mountpoint))
          throw createUserError(
            "Der Mountpoint muss ohne Leerzeichen angegeben sein.",
          );
        if (!username || username.length > 128)
          throw createUserError("Bitte gib einen gültigen Benutzernamen ein.");
        if (name.length < 2 || name.length > 48)
          throw createUserError(
            "Der Servername muss zwischen 2 und 48 Zeichen lang sein.",
          );
        if (password.length > 1024)
          throw createUserError(
            "Das Passwort darf höchstens 1024 Zeichen lang sein.",
          );

        const stored = await dependencies.profiles.readStoredSettings();
        const existing = await ensureServerProfiles(stored);
        const id =
          typeof input.id === "string" && /^[a-z0-9-]{1,64}$/.test(input.id)
            ? input.id
            : randomUUID();
        const previous = existing.profiles.find((profile) => profile.id === id);
        if (id === "default" && (!previous || host !== previous.host || port !== previous.port
            || mountpoint !== previous.mountpoint || (input.tls === true) !== previous.tls))
          throw createUserError("Das MischWerk-Sendeziel wird ausschließlich durch den Inhaber in der Verwaltung gepflegt.");
        if (
          !previous &&
          existing.profiles.filter((profile) => profile.id !== "default")
            .length >= 20
        )
          throw createUserError(
            "Es können höchstens 20 zusätzliche Sendeserver gespeichert werden.",
          );
        const duplicateName = existing.profiles.some(
          (profile) =>
            profile.id !== id &&
            profile.name.toLocaleLowerCase("de-DE") ===
              name.toLocaleLowerCase("de-DE"),
        );
        if (duplicateName)
          throw createUserError(
            "Ein Sendeserver mit diesem Namen existiert bereits.",
          );
        let passwordEncrypted =
          typeof previous?.passwordEncrypted === "string"
            ? previous.passwordEncrypted
            : "";

        if (input.clearPassword === true) {
          passwordEncrypted = "";
        } else if (password) {
          await initializeSafeStorage(safeStorage);
          const encrypted = await safeStorage.encryptStringAsync(password);
          passwordEncrypted = encrypted.toString("base64");
        }
        if (
          id === "default" &&
          !passwordEncrypted &&
          input.clearPassword !== true
        )
          throw createUserError(
            "Bitte gib das Passwort deines persönlichen SPCast-Moderatorenzugangs ein.",
          );

        const server = {
          id,
          name,
          host,
          port,
          mountpoint,
          username,
          tls: input.tls === true,
          isPublic: input.isPublic === true,
          passwordEncrypted,
          bitrateKbps: previous?.bitrateKbps || 128,
          ...(id === "default" && Number.isInteger(previous?.builtInRevision)
            ? {
                builtInRevision: previous.builtInRevision,
                builtInPresetId: previous.builtInPresetId,
              }
            : {}),
        };
        const profiles = previous
          ? existing.profiles.map((profile) =>
              profile.id === id ? server : profile,
            )
          : [...existing.profiles, server];
        await dependencies.profiles.saveStoredSettings({
          server,
          serverProfiles: profiles,
          activeServerId: id,
        });

        return {
          activeServerId: id,
          profiles: profiles.map(sanitizeServerProfile),
        };
      },
    );
  }
  return {
    prepare,
    connect,
    ensureServerProfiles,
    sanitizeMicrophoneSettings,
    validateServerProfile,
  };
}
module.exports = { createSettingsRuntime };
