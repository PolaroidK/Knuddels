"use strict";
const { app } = require("electron");
const fs = require("node:fs/promises");
const path = require("node:path");
const { registerShowPreparationIpc } = require("./show-preparation");
const { createSettingsStore } = require("./settings-store");
const { createProfileStore } = require("./profile-store");
const { sanitizePlaylistDefinitions } = require("./library-ipc");
const { FIXED_FIREBASE_PROJECT_ID } = require("./firebase-project-config");

// Zuständigkeit: profiles. Zustand bleibt in dieser Programminstanz.
function createProfilesRuntime(dependencies, { store } = {}) {
  let settingsStore,
    microphoneConfiguration,
    microphoneConfigurationProfile,
    profileStore,
    activeProfileId,
    accountProfileSelection,
    readStoredSettings,
    saveStoredSettings;
  function getProfileStore() {
    profileStore ??= createProfileStore(app.getPath("userData"));
    return profileStore;
  }

  function getSettingsPath() {
    return getProfileStore().getSettingsPath(activeProfileId);
  }

  function getSettingsStore() {
    settingsStore ??= createSettingsStore(getSettingsPath());
    return settingsStore;
  }

  function hasSavedMicrophoneSettings(microphone) {
    return (
      microphone &&
      typeof microphone === "object" &&
      !Array.isArray(microphone) &&
      ["deviceId", "volume", "ducking", "hotkey"].some((key) =>
        Object.hasOwn(microphone, key),
      )
    );
  }

  async function copyLibraryMetadataCache(sourceProfileId, kind) {
    const cacheName = `library-${kind}-metadata.json`;
    const sourcePath = path.join(
      path.dirname(getProfileStore().getSettingsPath(sourceProfileId)),
      cacheName,
    );
    const targetPath = path.join(path.dirname(getSettingsPath()), cacheName);
    try {
      await fs.access(targetPath);
      return;
    } catch (error) {
      if (error.code !== "ENOENT") return;
    }
    try {
      await fs.copyFile(sourcePath, targetPath);
    } catch {}
  }

  async function inheritProfileSettings(profiles) {
    const current = await readStoredSettings();
    const needs = {
      microphone: !hasSavedMicrophoneSettings(current.microphone),
      musicFolder:
        typeof current.library?.musicFolder !== "string" ||
        !current.library.musicFolder,
      jingleFolder:
        typeof current.library?.jingleFolder !== "string" ||
        !current.library.jingleFolder,
      playlists: !Array.isArray(current.library?.playlists),
    };
    if (!Object.values(needs).some(Boolean)) return;

    const candidates = profiles
      .filter((profile) => profile.id !== activeProfileId)
      .sort((left, right) =>
        left.id === "default"
          ? -1
          : right.id === "default"
            ? 1
            : (right.createdAt || 0) - (left.createdAt || 0),
      );
    for (const profile of candidates) {
      let stored;
      try {
        stored = await createSettingsStore(
          getProfileStore().getSettingsPath(profile.id),
        ).read();
      } catch {}
      if (!stored) continue;

      const update = {};
      const library = {};
      const copiedCaches = [];
      if (needs.microphone && hasSavedMicrophoneSettings(stored.microphone)) {
        update.microphone = dependencies.settings.sanitizeMicrophoneSettings({
          ...stored.microphone,
          deviceId: "system-default",
        });
        needs.microphone = false;
      }
      if (
        needs.musicFolder &&
        typeof stored.library?.musicFolder === "string" &&
        stored.library.musicFolder
      ) {
        library.musicFolder = stored.library.musicFolder;
        needs.musicFolder = false;
        copiedCaches.push("music");
      }
      if (
        needs.jingleFolder &&
        typeof stored.library?.jingleFolder === "string" &&
        stored.library.jingleFolder
      ) {
        library.jingleFolder = stored.library.jingleFolder;
        needs.jingleFolder = false;
        copiedCaches.push("jingle");
      }
      if (needs.playlists && Array.isArray(stored.library?.playlists)) {
        library.playlists = sanitizePlaylistDefinitions(
          stored.library.playlists,
        );
        needs.playlists = false;
      }
      if (Object.keys(library).length) update.library = library;
      if (Object.keys(update).length) await saveStoredSettings(update);
      for (const kind of copiedCaches)
        await copyLibraryMetadataCache(profile.id, kind);
      if (!Object.values(needs).some(Boolean)) return;
    }
  }

  function selectAccountProfile(session, { claimLegacy = false } = {}) {
    const operation = accountProfileSelection.then(async () => {
      await settingsStore?.flush();
      const registry = await getProfileStore().activateFirebaseAccount(
        FIXED_FIREBASE_PROJECT_ID,
        session.uid,
        session.displayName,
        { claimLegacy },
      );
      if (registry.activeProfileId === activeProfileId) return;
      for (const kind of ["music", "jingles"])
        dependencies.catalog.setWatchedFolder(kind, null);
      activeProfileId = registry.activeProfileId;
      settingsStore = undefined;
      microphoneConfiguration = null;
      microphoneConfigurationProfile = "";
      for (const map of [
        dependencies.catalog.mediaFiles,
        dependencies.catalog.jingleFiles,
        dependencies.catalog.mediaCloudTrackIds,
        dependencies.catalog.jingleCloudTrackIds,
      ])
        map.clear();
      await inheritProfileSettings(registry.profiles);
    });
    accountProfileSelection = operation.catch(() => {});
    return operation;
  }

  function prepare() {
    profileStore = store;
    activeProfileId = "default";
    accountProfileSelection = Promise.resolve();
    readStoredSettings = () => getSettingsStore().read();
    saveStoredSettings = (update) => getSettingsStore().save(update);
  }
  function connect() {
    registerShowPreparationIpc({
      ipcMain: dependencies.core.ipcMain,
      readStoredSettings,
      saveStoredSettings,
      jingleFiles: dependencies.catalog.jingleFiles,
    });
    dependencies.core.ipcMain.handle("profiles:load", async () => {
      const registry = await getProfileStore().initialize();
      activeProfileId = registry.activeProfileId;
      return registry;
    });
    dependencies.core.ipcMain.handle("cloud:sign-out", async () => {
      await dependencies.audio?.broadcastControl?.disconnected().catch(() => {});
      dependencies.audio?.broadcastControl?.reset();
      for (const kind of ["music", "jingles"])
        dependencies.catalog.setWatchedFolder(kind, null);
      await settingsStore?.flush();
      const engine = dependencies.engine.audioEngine;
      if (engine && engine.exitCode === null) {
        await new Promise((resolve) => {
          const timeout = setTimeout(() => engine.kill(), 3000);
          engine.once("close", () => {
            clearTimeout(timeout);
            resolve();
          });
          engine.stdin.end();
        });
      }
      return (await dependencies.cloud.getFirebaseProfileClient()).signOut();
    });
  }
  return {
    prepare,
    connect,
    get accountProfileSelection() {
      return accountProfileSelection;
    },
    set accountProfileSelection(value) {
      accountProfileSelection = value;
    },
    get activeProfileId() {
      return activeProfileId;
    },
    set activeProfileId(value) {
      activeProfileId = value;
    },
    getProfileStore,
    getSettingsPath,
    getSettingsStore,
    hasSavedMicrophoneSettings,
    inheritProfileSettings,
    get microphoneConfiguration() {
      return microphoneConfiguration;
    },
    set microphoneConfiguration(value) {
      microphoneConfiguration = value;
    },
    get microphoneConfigurationProfile() {
      return microphoneConfigurationProfile;
    },
    set microphoneConfigurationProfile(value) {
      microphoneConfigurationProfile = value;
    },
    get readStoredSettings() {
      return readStoredSettings;
    },
    get saveStoredSettings() {
      return saveStoredSettings;
    },
    selectAccountProfile,
    get settingsStore() {
      return settingsStore;
    },
    set settingsStore(value) {
      settingsStore = value;
    },
  };
}
module.exports = { createProfilesRuntime };
