"use strict";
const { createUserError } = require("./user-errors");
const { registerStudioWishIpc } = require("./studio-wish-ipc");
const { app, safeStorage } = require("electron");
const path = require("node:path");
const { createFirebaseProfileClient } = require("./firebase-profile-client");
const { createFirebaseTokenStore } = require("./firebase-token-store");
const {
  decryptSafeStorageString,
  initializeSafeStorage,
} = require("./safe-storage");
const {
  FIXED_FIREBASE_PROJECT_ID,
  readFirebaseProjectConfig,
} = require("./firebase-project-config");
const {
  deriveCloudEncryptionKey,
  encryptCloudSecret,
  decryptCloudSecret,
} = require("./cloud-secret");
const {
  cloudServerPasswordsRequired,
  createCloudProfileSnapshot,
  createLoadedProfileResult,
  mergeCloudProfile,
  storedSettingsFromMerge,
  validateCloudProfileSnapshot,
} = require("./cloud-profile-data");
const { transitionDjHandover } = require("./dj-handover-transition");

// Zuständigkeit: cloud. Zustand bleibt in dieser Programminstanz.
function createCloudRuntime(dependencies) {
  let FIREBASE_ACCOUNT_PROFILE_ID,
    firebaseProfileClientPromise,
    firebaseTokenStore;
  async function getFirebaseProfileClient() {
    if (!firebaseProfileClientPromise) {
      firebaseProfileClientPromise = (async () => {
        const userDataPath = app.getPath("userData");
        const configPath = app.isPackaged
          ? path.join(process.resourcesPath, "firebase-config.json")
          : path.join(
              __dirname,
              "..",
              "..",
              "../../build/live-studio",
              "config",
              "firebase-config.json",
            );
        let config;
        try {
          config = await readFirebaseProjectConfig(configPath);
        } catch (error) {
          if (app.isPackaged || error.code !== "ENOENT") throw error;
        }
        if ((!config?.apiKey || !config?.projectId) && !app.isPackaged)
          config = await readFirebaseProjectConfig(
            path.join(userDataPath, "firebase-config.json"),
          );
        config ??= { apiKey: "", projectId: "" };
        return createFirebaseProfileClient({
          ...config,
          tokenStore: getFirebaseTokenStore(),
        });
      })();
    }
    try {
      return await firebaseProfileClientPromise;
    } catch (error) {
      firebaseProfileClientPromise = undefined;
      throw error;
    }
  }

  function getFirebaseTokenStore() {
    firebaseTokenStore ??= createFirebaseTokenStore({
      userDataPath: app.getPath("userData"),
      safeStorage,
      projectId: FIXED_FIREBASE_PROJECT_ID,
    });
    return firebaseTokenStore;
  }

  function prepare() {
    FIREBASE_ACCOUNT_PROFILE_ID = "account";
  }
  function connect() {
    dependencies.core.ipcMain.handle("cloud:status", async () => {
      const status = await (
        await getFirebaseProfileClient()
      ).getSession({ restore: true });
      if (status.signedIn) {
        await dependencies.profiles.selectAccountProfile(status, {
          claimLegacy: true,
        });
        try {
          status.cloudEncryptionReady = Boolean(
            await getFirebaseTokenStore().loadCloudKey(),
          );
        } catch {
          status.cloudEncryptionReady = false;
        }
      }
      return status;
    });
    dependencies.core.ipcMain.handle("cloud:list-dj-accounts", async (_event, options) =>
      (await getFirebaseProfileClient()).listDjAccounts({ refresh: options?.refresh === true }),
    );
    registerStudioWishIpc({ ipcMain: dependencies.core.ipcMain, getClient: getFirebaseProfileClient,
      getControl: () => dependencies.audio.broadcastControl, getStore: dependencies.profiles.getSettingsStore });
    dependencies.core.ipcMain.handle("cloud:load-dj-handover", async () =>
      dependencies.audio.broadcastControl.loadHandover(),
    );
    dependencies.core.ipcMain.handle(
      "cloud:create-dj-handover",
      async (_event, input) => {
        if (!input || typeof input !== "object")
          throw createUserError("Wähle einen DJ für die Übergabe aus.");
        await dependencies.audio.broadcastControl.handover("handoverOffer", { toUid: input.toUid });
        return dependencies.audio.broadcastControl.loadHandover();
      },
    );
    dependencies.core.ipcMain.handle(
      "cloud:transition-dj-handover",
      async (_event, input) =>
        transitionDjHandover({
          get control() { return dependencies.audio.broadcastControl; },
          readTopic: async () =>
            (await dependencies.profiles.readStoredSettings()).showPreparation?.topic || "",
        }, input),
    );
    dependencies.core.ipcMain.handle("cloud:sign-in", async (_event, input) => {
      if (!input || typeof input !== "object")
        throw createUserError("Gib E-Mail-Adresse und Passwort ein.");
      const client = await getFirebaseProfileClient();
      const session = await client.signIn(input.email, input.password);
      try {
        await getFirebaseTokenStore().saveCloudKey(
          deriveCloudEncryptionKey(input.password, session.uid),
        );
        await dependencies.profiles.selectAccountProfile(session);
        return session;
      } catch (error) {
        await client.signOut();
        throw error;
      }
    });
    dependencies.core.ipcMain.handle(
      "cloud:password-reset",
      async (_event, email) =>
        (await getFirebaseProfileClient()).sendPasswordReset(email),
    );
    dependencies.core.ipcMain.handle(
      "cloud:update-name",
      async (_event, input) => {
        if (!input || typeof input !== "object")
          throw createUserError("Vor- und Nachname sind erforderlich.");
        return (await getFirebaseProfileClient()).updateDisplayName(
          input.firstName,
          input.lastName,
        );
      },
    );
    dependencies.core.ipcMain.handle(
      "cloud:save-profile",
      async (_event, input) => {
        if (!input || typeof input !== "object")
          throw createUserError("Das Cloudprofil ist ungültig.");
        const profileName = "Firebase-Konto";
        const stored = await dependencies.profiles.readStoredSettings();
        const serverState =
          await dependencies.settings.ensureServerProfiles(stored);
        const passwords = [];
        const additionalProfiles = serverState.profiles.filter(
          (profile) => profile.id !== "default",
        );
        for (const profile of additionalProfiles) {
          if (!profile.passwordEncrypted) continue;
          const password = await decryptSafeStorageString(
            safeStorage,
            Buffer.from(profile.passwordEncrypted, "base64"),
          );
          passwords.push({ id: profile.id, password });
        }
        let encryptedServerPasswords = null;
        if (passwords.length) {
          const cloudKey = await getFirebaseTokenStore().loadCloudKey();
          if (!cloudKey)
            throw createUserError(
              "Melde dich erneut an, um die Sendepasswörter verschlüsselt im Firebase-Profil zu sichern.",
            );
          encryptedServerPasswords = encryptCloudSecret(passwords, cloudKey);
        }
        const defaultServer = {
          ...(serverState.profiles.find(
            (profile) => profile.id === "default",
          ) || {}),
        };
        if (defaultServer.passwordEncrypted)
          defaultServer.password = await decryptSafeStorageString(
            safeStorage,
            Buffer.from(defaultServer.passwordEncrypted, "base64"),
          );
        const snapshot = createCloudProfileSnapshot(
          profileName,
          {
            ...stored,
            server: defaultServer,
            serverProfiles: additionalProfiles,
          },
          input.preferences,
          input.queue,
          {
            activeServerId:
              serverState.activeServerId === "default"
                ? ""
                : serverState.activeServerId,
            encryptedServerPasswords,
          },
        );
        const client = await getFirebaseProfileClient();
        const result = await client.saveProfile(
          FIREBASE_ACCOUNT_PROFILE_ID,
          snapshot,
        );
        const moderatorId =
          typeof defaultServer.mountpoint === "string"
            ? defaultServer.mountpoint.match(/^\/dj(\d{2,15})$/)?.[1]
            : "";
        if (defaultServer.password && defaultServer.username && moderatorId) {
          await client.saveDjAccess({
            host: defaultServer.host,
            port: defaultServer.port,
            mountpoint: defaultServer.mountpoint,
            moderatorId,
            username: defaultServer.username,
            password: defaultServer.password,
            tls: defaultServer.tls,
            isPublic: defaultServer.isPublic,
          });
        }
        return result;
      },
    );
    dependencies.core.ipcMain.handle("cloud:load-profile", async () => {
      const client = await getFirebaseProfileClient();
      const [snapshot, djAccess] = await Promise.all([
        client.loadProfile(FIREBASE_ACCOUNT_PROFILE_ID), client.loadDjAccess(),
      ]);
      if (!snapshot) return null;
      validateCloudProfileSnapshot(snapshot);

      const current = await dependencies.profiles.readStoredSettings();
      const localServerState =
        await dependencies.settings.ensureServerProfiles(current);
      let cloudPasswords = [];
      if (cloudServerPasswordsRequired(snapshot)) {
        const cloudKey = await getFirebaseTokenStore().loadCloudKey();
        if (!cloudKey)
          throw createUserError(
            "Melde dich erneut an, um die verschlüsselten Sendepasswörter zu laden.",
          );
        cloudPasswords = decryptCloudSecret(snapshot.encryptedServerPasswords, cloudKey);
      }
      const merged = mergeCloudProfile({
        snapshot,
        djAccess,
        current,
        localServerState,
        cloudPasswords,
        sanitizeMicrophone: dependencies.settings.sanitizeMicrophoneSettings,
      });
      if (merged.requiresSafeStorage) await initializeSafeStorage(safeStorage);
      const serverProfiles = [...merged.serverProfiles];
      for (const [index, password] of merged.pendingPasswords)
        serverProfiles[index] = {
          ...serverProfiles[index],
          passwordEncrypted: (
            await safeStorage.encryptStringAsync(password)
          ).toString("base64"),
        };
      const { microphone } = merged;
      await dependencies.profiles.saveStoredSettings(
        storedSettingsFromMerge({ ...merged, serverProfiles }),
      );
      dependencies.profiles.microphoneConfiguration = microphone;
      dependencies.profiles.microphoneConfigurationProfile =
        dependencies.profiles.activeProfileId;
      // Geräte werden nach der Anmeldung separat vorbereitet. Ein Aufnahmefehler darf kein Cloudprofil ablehnen.
      const availableCloudTrackIds = new Map([
        ...dependencies.catalog.mediaCloudTrackIds,
        ...dependencies.catalog.jingleCloudTrackIds,
      ]);
      return createLoadedProfileResult(snapshot, availableCloudTrackIds);
    });
  }
  return {
    prepare,
    connect,
    get firebaseProfileClientPromise() {
      return firebaseProfileClientPromise;
    },
    set firebaseProfileClientPromise(value) {
      firebaseProfileClientPromise = value;
    },
    getFirebaseProfileClient,
  };
}
module.exports = { createCloudRuntime };
