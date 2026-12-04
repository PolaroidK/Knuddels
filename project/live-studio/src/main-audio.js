"use strict";
const { createUserError } = require("./user-errors");
const { app, BrowserWindow, safeStorage } = require("electron");
const { registerBroadcastIpc } = require("./broadcast-ipc");
const { DEFAULT_NORMALIZATION_GAIN } = require("./audio-analysis");
const { createBroadcastControl } = require("./broadcast-control");

// Zuständigkeit: audio. Zustand bleibt in dieser Programminstanz.
function createAudioRuntime(dependencies) {
  let deckTrackIds,
    deckPlaying,
    broadcastSession,
    broadcastAcceptedAt,
    broadcastRequestedAt,
    firstPcmDiagnosticLogged, broadcastControl, jingleMonitorMuted = false;

  function prepare() {
    deckTrackIds = { A: null, B: null };
    deckPlaying = { A: false, B: false };
    broadcastAcceptedAt = null;
    broadcastRequestedAt = null;
    firstPcmDiagnosticLogged = false;
  }
  function connect() {
    broadcastControl = createBroadcastControl({
      getClient: dependencies.cloud.getFirebaseProfileClient,
      getStore: dependencies.profiles.getSettingsStore,
      getAudio: () => broadcastSession,
      onChange: state => {
        if (!state.confirmed) void dependencies.cloud.getFirebaseProfileClient()
          .then(client => client.clearWishQueueV2Cache()).catch(() => {});
        for (const window of BrowserWindow.getAllWindows())
          if (!window.webContents.isDestroyed()) window.webContents.send("broadcast:control-event", state);
      },
    });
    dependencies.core.ipcMain.handle("broadcast:control-status", () => broadcastControl.refresh());
    dependencies.core.ipcMain.handle("broadcast:reserve-again", async () => {
      const preparation = (await dependencies.profiles.readStoredSettings()).showPreparation || {};
      return broadcastControl.reserveAgain(preparation.topic || "", preparation.wishboxOpen !== false);
    });
    dependencies.core.ipcMain.handle("broadcast:set-topic", (_event, topic) => {
      if (typeof topic !== "string" || topic.length > 80 || /[\u0000-\u001f\u007f]/u.test(topic))
        throw createUserError("Das Sendungsthema darf höchstens 80 Zeichen enthalten.");
      return broadcastControl.setTopic(topic);
    });
    dependencies.core.ipcMain.handle("broadcast:set-wishbox", (_event, open) => {
      if (typeof open !== "boolean") throw createUserError("Die Wunschboxeinstellung ist ungültig.");
      return broadcastControl.setWishbox(open);
    });
    registerBroadcastIpc({
      broadcastControl,
      authorizeBroadcast: async () =>
        (
          await dependencies.cloud.getFirebaseProfileClient()
        ).requireDjPermission(),
      ipcMain: dependencies.core.ipcMain,
      BrowserWindow,
      app,
      safeStorage,
      getSession: () => broadcastSession,
      setSession: (session) => {
        broadcastSession = session;
      },
      diagnostics: {
        get requestedAt() {
          return broadcastRequestedAt;
        },
        set requestedAt(value) {
          broadcastRequestedAt = value;
        },
        get acceptedAt() {
          return broadcastAcceptedAt;
        },
        set acceptedAt(value) {
          broadcastAcceptedAt = value;
        },
        get firstPcmLogged() {
          return firstPcmDiagnosticLogged;
        },
        set firstPcmLogged(value) {
          firstPcmDiagnosticLogged = value;
        },
      },
      readStoredSettings: dependencies.profiles.readStoredSettings,
      ensureServerProfiles: dependencies.settings.ensureServerProfiles,
      validateServerProfile: dependencies.settings.validateServerProfile,
      startAudioEngine: dependencies.engine.startAudioEngine,
      sendAudioCommand: dependencies.engine.sendAudioCommand,
      audioEngineAvailable: () => Boolean(dependencies.engine.audioEngine),
    });
    dependencies.core.ipcMain.handle(
      "audio:command",
      async (_event, request) => {
        if (!request || typeof request !== "object")
          throw createUserError("Ungültiger Audiobefehl.");
        if (request.action === "analysis-prioritize") {
          const filePath = dependencies.catalog.mediaFiles.get(request.trackId);
          if (!filePath) return { audioAnalysis: null };
          let metadata = dependencies.catalog.audioMetadata.get(filePath);
          dependencies.catalog.prioritizeAnalysisPath(filePath);
          const waitMs = Number.isFinite(Number(request.waitMs))
            ? Math.min(1500, Math.max(0, Number(request.waitMs)))
            : 1500;
          if (
            !metadata?.audioAnalysis &&
            waitMs > 0 &&
            dependencies.catalog.analysisWorkers.size
          ) {
            await dependencies.catalog.waitForAnalysis(filePath, waitMs);
            metadata = dependencies.catalog.audioMetadata.get(filePath);
          }
          return { audioAnalysis: metadata?.audioAnalysis || null };
        }
        const allowedActions = new Set([
          "load",
          "play",
          "pause",
          "seek",
          "volume",
          "normalization",
          "unload",
          "preview",
          "stop-preview",
          "jingle-play",
          "jingle-prepare",
          "jingle-stop",
          "jingle-monitor",
          "music-fade",
          "microphone-devices",
          "microphone-start",
          "microphone-prepare",
          "microphone-stop",
          "microphone-hotkey",
          "broadcast-attach",
          "broadcast-detach",
          "broadcast-mute",
          "crossfade",
          "crossfade-cancel",
        ]);
        if (!allowedActions.has(request.action))
          throw createUserError("Unbekannter Audiobefehl.");

        const command = { action: request.action };
        if (["jingle-play", "jingle-prepare"].includes(request.action)) command.monitorMuted = jingleMonitorMuted;
        if (request.action === "broadcast-detach")
          command.drain = request.drain === true;
        if (request.action === "jingle-monitor") {
          if (typeof request.muted !== "boolean") throw createUserError("Die Jingle-Abhöreinstellung ist ungültig.");
          command.muted = request.muted;
        }
        if (request.action === "broadcast-mute")
          command.muted = request.muted === true;
        if (request.action === "broadcast-mute" && request.muted === false && broadcastSession?.muted)
          broadcastControl.claimIntro();
        if (
          [
            "microphone-devices",
            "microphone-stop",
            "broadcast-detach",
            "broadcast-mute",
            "jingle-stop",
            "jingle-monitor",
            "crossfade-cancel",
          ].includes(request.action)
        ) {
          // Diese Befehle sprechen kein Musikdeck an.
        } else if (request.action === "music-fade") {
          command.value = request.value === 0 ? 0 : 1;
          command.durationMs = Math.max(
            0,
            Math.min(2000, Number(request.durationMs) || 0),
          );
          if (request.fadeId !== undefined) {
            if (
              typeof request.fadeId !== "string" ||
              !/^[A-Za-z0-9_-]{1,100}$/.test(request.fadeId)
            )
              throw createUserError("Die Musikblende ist ungültig.");
            command.fadeId = request.fadeId;
          }
        } else if (request.action === "broadcast-attach") {
          const port = Number(request.port);
          if (!Number.isInteger(port) || port < 1 || port > 65535)
            throw createUserError("Der lokale Sendeausgang ist ungültig.");
          command.host = "127.0.0.1";
          command.port = port;
          command.muted = request.muted === true;
        } else if (
          request.action === "microphone-start" ||
          request.action === "microphone-prepare"
        ) {
          if (
            !dependencies.profiles.microphoneConfiguration ||
            dependencies.profiles.microphoneConfigurationProfile !==
              dependencies.profiles.activeProfileId
          ) {
            dependencies.profiles.microphoneConfiguration =
              dependencies.settings.sanitizeMicrophoneSettings(
                (await dependencies.profiles.readStoredSettings()).microphone,
              );
            dependencies.profiles.microphoneConfigurationProfile =
              dependencies.profiles.activeProfileId;
          }
          const microphone = dependencies.profiles.microphoneConfiguration;
          if (!microphone.deviceId)
            throw createUserError(
              "Wähle zuerst ein Mikrofon in den Mikrofoneinstellungen aus.",
            );
          command.deviceId = microphone.deviceId;
          command.volume = microphone.volume;
          command.duckingDb = microphone.duckingDb;
          command.voiceProfile = microphone.voiceProfile;
          command.noiseReduction = microphone.noiseReduction;
        } else if (request.action === "crossfade") {
          if (
            !["A", "B"].includes(request.outgoing) ||
            !["A", "B"].includes(request.incoming) ||
            request.outgoing === request.incoming ||
            typeof request.fadeId !== "string" ||
            request.fadeId.length > 100
          )
            throw createUserError("Ungültige Überblendung.");
          command.outgoing = request.outgoing;
          command.incoming = request.incoming;
          command.fadeId = request.fadeId;
          command.durationMs = Math.max(
            10,
            Math.min(20000, Number(request.durationMs) || 100),
          );
          command.cueIn = Math.max(
            0,
            Math.min(86400, Number(request.cueIn) || 0),
          );
          if (Number.isFinite(request.cueOut))
            command.cueOut = Math.max(0, Math.min(86400, request.cueOut));
          if (Number.isFinite(request.startAt))
            command.startAt = Math.max(0, Math.min(86400, request.startAt));
          command.naturalOutgoing = request.naturalOutgoing === true;
          command.naturalIncoming = request.naturalIncoming === true;
        } else if (request.action === "microphone-hotkey") {
          const stored = await dependencies.profiles.readStoredSettings();
          command.hotkey = dependencies.settings.sanitizeMicrophoneSettings(
            stored.microphone,
          ).hotkey;
        } else if (request.action === "preview") {
          const filePath =
            dependencies.catalog.mediaFiles.get(request.trackId) ||
            dependencies.catalog.jingleFiles.get(request.trackId);
          if (!filePath)
            throw createUserError("Der Titel ist nicht mehr verfügbar.");
          command.path = filePath;
          command.trackId = request.trackId;
        } else if (
          request.action === "jingle-play" ||
          request.action === "jingle-prepare"
        ) {
          const filePath = dependencies.catalog.jingleFiles.get(
            request.trackId,
          );
          if (!filePath)
            throw createUserError("Der Jingle ist nicht mehr verfügbar.");
          command.path = filePath;
          command.trackId = request.trackId;
          command.normalizationGain = DEFAULT_NORMALIZATION_GAIN;
          if (request.playbackId !== undefined) {
            if (
              typeof request.playbackId !== "string" ||
              !/^[A-Za-z0-9_-]{1,100}$/.test(request.playbackId)
            )
              throw createUserError("Der Jingle-Ablauf ist ungültig.");
            command.playbackId = request.playbackId;
          }
          dependencies.catalog.prioritizeAnalysisPath(filePath);
        } else if (request.action !== "stop-preview") {
          if (request.deck !== "A" && request.deck !== "B")
            throw createUserError("Unbekanntes Deck.");
          command.deck = request.deck;
        }

        if (request.action === "load") {
          command.onlyIfIdle = request.onlyIfIdle === true;
          const filePath =
            dependencies.catalog.mediaFiles.get(request.trackId) ||
            dependencies.catalog.jingleFiles.get(request.trackId);
          if (!filePath)
            throw createUserError("Der Titel ist nicht mehr verfügbar.");
          command.path = filePath;
          command.normalizationGain = DEFAULT_NORMALIZATION_GAIN;
          dependencies.catalog.prioritizeAnalysisPath(filePath);
        } else if (request.action === "seek") {
          command.seconds = Math.max(
            0,
            Math.min(86400, Number(request.seconds) || 0),
          );
        } else if (request.action === "volume") {
          command.value = Math.max(0, Math.min(1, Number(request.value) || 0));
          if (Number.isFinite(Number(request.streamValue)))
            command.streamValue = Math.max(
              0,
              Math.min(1, Number(request.streamValue)),
            );
        } else if (request.action === "play") {
          command.streamFade = false;
        } else if (request.action === "normalization") {
          // Alte oder verspätete Analysebefehle dürfen den Originalpegel nicht absenken.
          return { updated: false };
        }

        await dependencies.engine.startAudioEngine();
        const result = await dependencies.engine.sendAudioCommand(command);
        if (request.action === "jingle-monitor") jingleMonitorMuted = command.muted;
        if (request.action === "broadcast-mute" && broadcastSession) broadcastSession.muted = command.muted;
        if (
          request.action === "load" ||
          request.action === "unload" ||
          request.action === "pause"
        )
          deckPlaying[request.deck] = false;
        if (request.action === "play") deckPlaying[request.deck] = true;
        if (request.action === "crossfade")
          deckPlaying[request.incoming] = true;
        if (request.action === "load")
          deckTrackIds[request.deck] = request.trackId;
        if (request.action === "load") {
          const metadata = dependencies.catalog.audioMetadata.get(command.path);
          result.audioAnalysis = metadata?.audioAnalysis || null;
        }
        if (request.action === "unload") deckTrackIds[request.deck] = null;

        const playedTrackId =
          request.action === "crossfade"
            ? deckTrackIds[request.incoming]
            : request.action === "play"
              ? deckTrackIds[request.deck]
              : request.action === "jingle-play"
                ? request.trackId
                : null;
        if (playedTrackId) {
          result.lastPlayed =
            await dependencies.catalog.recordTrackPlayed(playedTrackId);
        }
        return result;
      },
    );
  }
  return {
    prepare,
    connect,
    get broadcastControl() { return broadcastControl; },
    get broadcastAcceptedAt() {
      return broadcastAcceptedAt;
    },
    set broadcastAcceptedAt(value) {
      broadcastAcceptedAt = value;
    },
    get broadcastRequestedAt() {
      return broadcastRequestedAt;
    },
    set broadcastRequestedAt(value) {
      broadcastRequestedAt = value;
    },
    get broadcastSession() {
      return broadcastSession;
    },
    set broadcastSession(value) {
      broadcastSession = value;
    },
    get deckPlaying() {
      return deckPlaying;
    },
    get firstPcmDiagnosticLogged() {
      return firstPcmDiagnosticLogged;
    },
    set firstPcmDiagnosticLogged(value) {
      firstPcmDiagnosticLogged = value;
    },
  };
}
module.exports = { createAudioRuntime };
