"use strict";
const { createUserError } = require("./user-errors");
const { app, BrowserWindow } = require("electron");
const { randomUUID } = require("node:crypto");
const { spawn } = require("node:child_process");
const path = require("node:path");

// Zuständigkeit: engine. Zustand bleibt in dieser Programminstanz.
function createEngineRuntime(dependencies) {
  let audioEngine, audioEngineReady, audioRequests;
  function startAudioEngine() {
    if (audioEngineReady) return audioEngineReady;
    audioEngineReady = new Promise((resolve, reject) => {
      let ready = false;
      const executable = path.join(
        process.resourcesPath,
        "audio-engine",
        "Mischwerk.AudioEngine.exe",
      );
      const isPublished =
        app.isPackaged && require("node:fs").existsSync(executable);
      const command = isPublished ? executable : "dotnet";
      const args = isPublished
        ? []
        : [
            "run",
            "--no-launch-profile",
            "--project",
            path.join(
              __dirname,
              "..",
              "audio-engine",
              "Mischwerk.AudioEngine.csproj",
            ),
          ];
      audioEngine = spawn(command, args, {
        windowsHide: true,
        stdio: ["pipe", "pipe", "ignore"],
      });
      let buffered = "";
      audioEngine.stdout.setEncoding("utf8");
      audioEngine.stdout.on("data", (chunk) => {
        buffered += chunk;
        const lines = buffered.split(/\r?\n/);
        buffered = lines.pop() ?? "";
        for (const line of lines) {
          try {
            const message = JSON.parse(line);
            if (message.type === "ready") {
              ready = true;
              resolve();
            } else {
              handleAudioMessage(message);
            }
          } catch {
            /* discard malformed engine output */
          }
        }
      });
      audioEngine.once("error", () => {
        audioEngineReady = undefined;
        reject(
          createUserError(
            "Die lokale Audiokomponente konnte nicht gestartet werden.",
          ),
        );
      });
      audioEngine.once("exit", (code) => {
        if (!ready)
          reject(
            createUserError(
              "Die lokale Audiokomponente konnte nicht gestartet werden.",
            ),
          );
        audioEngine = undefined;
        audioEngineReady = undefined;
        for (const request of audioRequests.values())
          request.reject(
            createUserError("Die lokale Audiokomponente wurde beendet."),
          );
        audioRequests.clear();
        for (const window of BrowserWindow.getAllWindows()) {
          window.webContents.send("audio:event", { type: "engine-stopped" });
        }
      });
      setTimeout(() => {
        if (!ready)
          reject(
            createUserError("Die lokale Audiokomponente antwortet nicht."),
          );
      }, 15000).unref();
    });
    return audioEngineReady;
  }

  function handleAudioMessage(message) {
    if (message.type === "status" && Array.isArray(message.decks))
      for (const deck of message.decks)
        if (Object.hasOwn(dependencies.audio.deckPlaying, deck.deck))
          dependencies.audio.deckPlaying[deck.deck] = deck.playing === true;
    if (
      message.type === "diagnostic" &&
      message.stage === "first-nonsilent-pcm" &&
      !dependencies.audio.firstPcmDiagnosticLogged
    ) {
      dependencies.audio.firstPcmDiagnosticLogged = true;
      const timestampUtc = message.timestampUtc || new Date().toISOString();
      const timestamp = Date.parse(timestampUtc);
      const sinceClick =
        dependencies.audio.broadcastRequestedAt === null
          ? null
          : timestamp - dependencies.audio.broadcastRequestedAt;
      const sinceHandshake =
        dependencies.audio.broadcastAcceptedAt === null
          ? null
          : timestamp - dependencies.audio.broadcastAcceptedAt;
      console.info(
        `[Sendediagnose] Erster nicht stiller PCM-Block: ${timestampUtc} · ${sinceClick ?? "unbekannt"} ms seit Startklick · ${sinceHandshake ?? "Handshake noch offen"} ms seit Annahme`,
      );
    }
    if (
      (message.type === "result" || message.type === "error") &&
      audioRequests.has(message.id)
    ) {
      const request = audioRequests.get(message.id);
      audioRequests.delete(message.id);
      if (message.ok === false || message.type === "error")
        request.reject(
          createUserError(message.message || "Audiobefehl fehlgeschlagen."),
        );
      else request.resolve(message.result);
      return;
    }
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.webContents.isDestroyed()) {
        window.webContents.send("audio:event", message);
        if (message.type === "microphone-hotkey")
          window.webContents.send("microphone:hotkey", {
            pressed: message.pressed === true,
          });
      }
    }
  }

  function sendAudioCommand(command) {
    const id = randomUUID();
    return new Promise((resolve, reject) => {
      audioRequests.set(id, { resolve, reject });
      audioEngine.stdin.write(
        `${JSON.stringify({ ...command, id })}\n`,
        (error) => {
          if (error) {
            audioRequests.delete(id);
            reject(
              createUserError("Der Audiobefehl konnte nicht übergeben werden."),
            );
          }
        },
      );
      setTimeout(() => {
        if (!audioRequests.has(id)) return;
        audioRequests.delete(id);
        reject(createUserError("Die Audiokomponente antwortet nicht."));
      }, 5000).unref();
    });
  }

  function prepare() {
    audioRequests = new Map();
  }
  function connect() {}
  return {
    prepare,
    connect,
    get audioEngine() {
      return audioEngine;
    },
    set audioEngine(value) {
      audioEngine = value;
    },
    get audioEngineReady() {
      return audioEngineReady;
    },
    set audioEngineReady(value) {
      audioEngineReady = value;
    },
    sendAudioCommand,
    startAudioEngine,
  };
}
module.exports = { createEngineRuntime };
