"use strict";

const { createUserError, userErrorMessage } = require("./user-errors");

const { BroadcastSession } = require("./broadcast");
const { decryptSafeStorageString } = require("./safe-storage");
const { cleanMetadataText } = require("./broadcast-metadata");
const { usesAutoDjStart, waitForAutoDjEnd } = require("./auto-dj-start");

function registerBroadcastIpc(runtime) {
  const {
    ipcMain, BrowserWindow, app, safeStorage,
    getSession, setSession, diagnostics,
    readStoredSettings, ensureServerProfiles, validateServerProfile,
    startAudioEngine, sendAudioCommand,
  } = runtime;
  let startPromise;
  let generation = 0;
  let startAbortController;

  function publishStatus(status) {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.webContents.isDestroyed()) window.webContents.send("broadcast:event", status);
    }
  }

  ipcMain.handle("broadcast:start", async (_event, options = {}) => {
    const requestedAt = Date.now();
    diagnostics.requestedAt = requestedAt;
    diagnostics.acceptedAt = null;
    diagnostics.firstPcmLogged = false;
    console.info(`[Sendediagnose] Sendung starten: ${new Date(requestedAt).toISOString()}`);
    if (startPromise) return startPromise;
    if (getSession() && getSession().status === "live") return { status: "live" };
    const requestGeneration = ++generation;
    const controller = new AbortController();
    startAbortController = controller;

    startPromise = (async () => {
      try {
        publishStatus({ status: "connecting", text: "Verbinde mit Sendeserver …" });
        await runtime.authorizeBroadcast();
        if (requestGeneration !== generation) return { status: "offline" };
        const stored = await readStoredSettings();
        const { profiles, activeServerId } = await ensureServerProfiles(stored);
        const server = profiles.find((profile) => profile.id === activeServerId);
        if (!server?.passwordEncrypted)
          throw createUserError("Bitte speichere zuerst die Sendeserverdaten einschließlich Passwort.");
        const profile = validateServerProfile(server);
        if (!await safeStorage.isAsyncEncryptionAvailable())
          throw createUserError("Das gespeicherte Serverpasswort kann hier nicht entschlüsselt werden.");

        const password = await decryptSafeStorageString(safeStorage, Buffer.from(server.passwordEncrypted, "base64"));
        if (!password) throw createUserError("Das gespeicherte Serverpasswort ist leer.");
        if (requestGeneration !== generation) return { status: "offline" };
        const publicIdentity = await runtime.broadcastControl?.prepareStart({ server: { ...profile, id: server.id }, password,
          handover: options?.handover === true, topic: stored.showPreparation?.topic || "",
          wishboxOpen: stored.showPreparation?.wishboxOpen !== false });
        const presenterName = publicIdentity?.presenterName || "Radio MischWerk";
        if (requestGeneration !== generation) {
          await runtime.broadcastControl?.disconnected().catch(() => {});
          return { status: "offline" };
        }
        await startAudioEngine();
        if (requestGeneration !== generation) return { status: "offline" };
        const session = new BroadcastSession({
          server: { ...profile, id: server.id, isBuiltIn: server.id === "default", presenterName },
          password,
          app,
          muted: options?.handover === true,
          beforeConnect: async ({ warmup, prepare, discard }) => {
            if (options?.handover === true || !usesAutoDjStart(server)) {
              await runtime.broadcastControl?.assertReservation();
              return;
            }
            await warmup();
            controller.signal.throwIfAborted();
            publishStatus({ status: "connecting", text: "AutoDJ-Titelende wird ermittelt …", autoDjWait: { remainingSeconds: null, title: "" } });
            const readiness = await (runtime.waitForAutoDjEnd || waitForAutoDjEnd)({
              signal: controller.signal,
              onUpdate: autoDjWait => {
                if (requestGeneration === generation) publishStatus({ status: "connecting", text: "AutoDJ spielt seinen Titel zu Ende …", autoDjWait });
              },
              discard,
              prepare: async () => {
                await runtime.authorizeBroadcast();
                await runtime.broadcastControl?.assertReservation();
                controller.signal.throwIfAborted();
                const latest = await ensureServerProfiles(await readStoredSettings());
                controller.signal.throwIfAborted();
                if (latest.activeServerId !== activeServerId
                    || JSON.stringify(latest.profiles.find(item => item.id === activeServerId)) !== JSON.stringify(server))
                  throw createUserError("Die Sendeserver-Einstellungen wurden während des Countdowns geändert. Bitte starte die Sendung erneut.");
                await prepare();
                controller.signal.throwIfAborted();
              },
            });
            controller.signal.throwIfAborted();
            publishStatus({ status: "connecting", text: "AutoDJ-Titel beendet · verbinde mit Sendeserver …" });
            return readiness;
          },
          attachAudio: (command) => sendAudioCommand(command),
          detachAudio: (options = {}) => runtime.audioEngineAvailable() ? sendAudioCommand({ action: "broadcast-detach", drain: options.drain === true }) : Promise.resolve(),
          onDiagnostic: (stage) => {
            if (stage === "handshake-angenommen") diagnostics.acceptedAt = Date.now();
            console.info(`[Sendediagnose] ${stage}: ${new Date().toISOString()}`);
          },
          onStatus: (status) => {
            if (requestGeneration !== generation && status.status !== "offline") return;
            publishStatus({ ...status, presenterName });
            runtime.broadcastControl?.connectionChanged(status);
            if (status.status === "error") { controller.abort(); setSession(null); }
          },
        });
        setSession(session);
        try {
          const result = await session.start();
          await runtime.broadcastControl?.confirmConnected();
          return result;
        } catch (error) {
          await session.stop({ notify: false });
          setSession(null);
          throw error;
        }
      } catch (error) {
        if (requestGeneration !== generation) return { status: "offline" };
        setSession(null);
        const message = userErrorMessage(error, "Die Verbindung zum Sendeserver ist fehlgeschlagen.");
        publishStatus({ status: "error", text: message });
        await runtime.broadcastControl?.disconnected().catch(() => {});
        throw createUserError(message);
      }
    })().finally(() => {
      startPromise = null;
      if (startAbortController === controller) startAbortController = null;
    });
    return startPromise;
  });

  ipcMain.handle("broadcast:stop", async (_event, options) => {
    ++generation;
    startAbortController?.abort();
    const session = getSession();
    setSession(null);
    const result = await session?.stop({ drain: options?.drain === true });
    // Ein Cloudfehler darf das tatsächliche Trennen weder verhindern noch als gescheitert ausgeben.
    await runtime.broadcastControl?.disconnected().catch(() => {});
    if (!session) publishStatus({ status: "offline", text: "Sendung beendet" });
    return { status: "offline", drained: options?.drain === true ? result?.drained === true : result?.drained };
  });

  ipcMain.handle("broadcast:update-metadata", async (_event, input) => {
    const title = cleanMetadataText(input);
    if (!title) throw createUserError("Der Titel für die Streamanzeige ist ungültig.");
    const session = getSession();
    if (!session || session.status !== "live") return { updated: false };
    await session.updateMetadata(title);
    return { updated: getSession() === session && session.status === "live" && !session.stopping };
  });
}

module.exports = { registerBroadcastIpc };
