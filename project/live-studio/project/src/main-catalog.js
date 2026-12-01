"use strict";
const { app, BrowserWindow, dialog } = require("electron");
const { createHash } = require("node:crypto");
const { Worker } = require("node:worker_threads");
const path = require("node:path");
const { createLibraryWatcher } = require("./library-watcher");
const { createLibraryIpc } = require("./library-ipc");
const { createCloudTrackKey } = require("./cloud-track-key");
const { analysisIsValid } = require("./audio-analysis");

// Zuständigkeit: catalog. Zustand bleibt in dieser Programminstanz.
function createCatalogRuntime(dependencies) {
  let mediaFiles,
    jingleFiles,
    mediaCloudTrackIds,
    jingleCloudTrackIds,
    audioMetadata,
    analysisWorkers,
    analysisWaiters,
    prioritizedAnalysisPath,
    watchedFolders,
    watcherGeneration,
    catalogRefreshInFlight,
    catalogRefreshPending,
    catalogRefreshRetryTimers,
    pruneMissingPlaylistTracks,
    libraryWatcher,
    libraryIpc;
  function prioritizeAnalysisPath(filePath) {
    if (typeof filePath !== "string" || !filePath) return;
    prioritizedAnalysisPath = filePath;
    for (const worker of analysisWorkers.values())
      worker.postMessage({ type: "prioritize", path: filePath });
  }

  function waitForAnalysis(filePath, timeoutMs = 15000) {
    return new Promise((resolve) => {
      const waiters = analysisWaiters.get(filePath) || new Set();
      const finish = (analysis) => {
        clearTimeout(timeout);
        waiters.delete(finish);
        if (waiters.size) analysisWaiters.set(filePath, waiters);
        else analysisWaiters.delete(filePath);
        resolve(analysis);
      };
      const timeout = setTimeout(() => finish(null), timeoutMs);
      waiters.add(finish);
      analysisWaiters.set(filePath, waiters);
      prioritizeAnalysisPath(filePath);
    });
  }

  function stableTrackId(kind, filePath) {
    const stablePath = path.resolve(filePath).toLowerCase();
    const digest = createHash("sha256")
      .update(`${kind}\0${stablePath}`, "utf8")
      .digest("hex")
      .slice(0, 32);
    return `${kind}-${digest}`;
  }

  async function readCatalog(
    folder,
    kind,
    targetMap,
    onProgress = () => {},
    shouldApply = () => true,
  ) {
    const cachePath = path.join(
      path.dirname(dependencies.profiles.getSettingsPath()),
      "library-" + kind + "-metadata.json",
    );
    const scan = await scanMusicFolder(folder, cachePath, onProgress);
    const stored = await dependencies.profiles.readStoredSettings();
    const lastPlayed = stored.library?.lastPlayed || {};
    const tracks = scan.tracks.map((track) => {
      const id = stableTrackId(kind, track.path);
      const relativePath = path.relative(folder, track.path);
      const cloudKey = createCloudTrackKey(
        kind === "music" ? "music" : "jingle",
        relativePath,
        track.fileSize,
        track,
      );
      return {
        id,
        cloudKey,
        title: track.title,
        artist: track.artist,
        album: track.album,
        genre: track.genre || "—",
        genres: track.genres || (track.genre && track.genre !== "—" ? [track.genre] : []),
        year: Number.isInteger(track.year) ? track.year : null,
        duration: track.duration,
        ramp: track.ramp || null,
        rampIssue: track.rampIssue || null,
        audioAnalysis:
          audioMetadata.get(track.path)?.audioAnalysis ||
          (analysisIsValid(track.audioAnalysis) ? track.audioAnalysis : null),
        lastPlayedAt: Number.isFinite(lastPlayed[id]) ? lastPlayed[id] : null,
      };
    });
    const applied = shouldApply(scan);
    if (applied) {
      const cloudTrackIds =
        kind === "music" ? mediaCloudTrackIds : jingleCloudTrackIds;
      if (scan.skipped === 0) {
        targetMap.clear();
        cloudTrackIds.clear();
      }
      for (let index = 0; index < tracks.length; index += 1) {
        targetMap.set(tracks[index].id, scan.tracks[index].path);
        audioMetadata.set(scan.tracks[index].path, {
          audioAnalysis: tracks[index].audioAnalysis,
          replayGain: scan.tracks[index].replayGain,
        });
        cloudTrackIds.set(tracks[index].cloudKey, tracks[index].id);
      }
      if (kind === "music" && scan.skipped === 0)
        await pruneMissingPlaylistTracks();
    }
    return {
      folderName: path.basename(folder),
      tracks,
      skipped: scan.skipped,
      issues: scan.issues || [],
      total: scan.total,
      cached: scan.cached,
      parsed: scan.parsed,
      cacheSaved: scan.cacheSaved,
    };
  }

  function sendLibraryEvent(channel, payload) {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.webContents.isDestroyed())
        window.webContents.send(channel, payload);
    }
  }

  function setWatchedFolder(kind, folder) {
    clearTimeout(catalogRefreshRetryTimers.get(kind));
    catalogRefreshRetryTimers.delete(kind);
    watcherGeneration[kind] += 1;
    watchedFolders[kind] = folder;
    libraryWatcher.watch(kind, folder);
  }

  function reportLibraryWatchError(kind) {
    sendLibraryEvent("library:watch-error", { kind });
  }

  function scheduleCatalogRefreshRetry(kind) {
    clearTimeout(catalogRefreshRetryTimers.get(kind));
    const retry = setTimeout(() => {
      catalogRefreshRetryTimers.delete(kind);
      void refreshWatchedCatalog(kind);
    }, 60_000);
    retry.unref?.();
    catalogRefreshRetryTimers.set(kind, retry);
  }

  async function refreshWatchedCatalog(kind) {
    if (catalogRefreshInFlight.has(kind)) {
      catalogRefreshPending.add(kind);
      return;
    }
    const folder = watchedFolders[kind];
    if (!folder) return;
    const generation = watcherGeneration[kind];
    const targetMap = kind === "music" ? mediaFiles : jingleFiles;
    catalogRefreshInFlight.add(kind);
    try {
      const catalogKind = kind === "music" ? "music" : "jingle";
      const catalog = await readCatalog(
        folder,
        catalogKind,
        targetMap,
        (progress) => {
          sendLibraryEvent("library:progress", {
            ...progress,
            watched: true,
            kind,
          });
        },
        () =>
          watchedFolders[kind] === folder &&
          watcherGeneration[kind] === generation,
      );
      if (
        watchedFolders[kind] === folder &&
        watcherGeneration[kind] === generation
      ) {
        if (catalog.skipped === 0) {
          clearTimeout(catalogRefreshRetryTimers.get(kind));
          catalogRefreshRetryTimers.delete(kind);
          sendLibraryEvent("library:changed", { kind, catalog });
        } else {
          sendLibraryEvent("library:watch-error", {
            kind,
            incomplete: true,
            skipped: catalog.skipped,
            issues: catalog.issues,
          });
          scheduleCatalogRefreshRetry(kind);
        }
      }
    } catch {
      sendLibraryEvent("library:watch-error", { kind });
      scheduleCatalogRefreshRetry(kind);
    } finally {
      catalogRefreshInFlight.delete(kind);
      if (catalogRefreshPending.delete(kind)) refreshWatchedCatalog(kind);
    }
  }

  async function recordTrackPlayed(trackId) {
    const isKnownTrack = mediaFiles.has(trackId) || jingleFiles.has(trackId);
    if (!isKnownTrack) return { playedAt: null, saved: false };
    const playedAt = Date.now();
    try {
      await dependencies.profiles
        .getSettingsStore()
        .saveTrackLastPlayed(trackId, playedAt);
      return { playedAt, saved: true };
    } catch {
      return { playedAt, saved: false };
    }
  }

  async function scanMusicFolder(folder, cachePath, onProgress) {
    const previousWorker = analysisWorkers.get(cachePath);
    if (previousWorker && previousWorker.threadId !== -1) {
      await new Promise((resolve) => {
        const timeout = setTimeout(() => {
          void previousWorker.terminate();
          resolve();
        }, 2000);
        previousWorker.once("exit", () => {
          clearTimeout(timeout);
          resolve();
        });
        previousWorker.postMessage({ type: "cancel" });
      });
    }
    return new Promise((resolve, reject) => {
      const worker = new Worker(path.join(__dirname, "library-worker.js"), {
        workerData: {
          folder,
          cachePath,
          prioritizedAnalysisPath,
          ffmpegPath: app.isPackaged
            ? path.join(
                process.resourcesPath,
                "audio-engine",
                "ffmpeg",
                "ffmpeg.exe",
              )
            : path.join(
                __dirname,
                "..",
                "..",
                "../../build/live-studio",
                "ffmpeg-runtime",
                "ffmpeg.exe",
              ),
        },
      });
      analysisWorkers.set(cachePath, worker);
      let completed = false;

      worker.on("message", (message) => {
        if (message.type === "progress") onProgress(message.progress);
        if (message.type === "analysis") {
          for (const finish of [...(analysisWaiters.get(message.path) || [])])
            finish(message.analysis || null);
          const metadata = audioMetadata.get(message.path);
          if (metadata && analysisIsValid(message.analysis)) {
            metadata.audioAnalysis = message.analysis;
            for (const [kind, files] of [
              ["music", mediaFiles],
              ["jingle", jingleFiles],
            ]) {
              const trackId = stableTrackId(kind, message.path);
              if (!files.has(trackId)) continue;
              sendLibraryEvent("library:analysis", {
                trackId,
                analysis: message.analysis,
              });
            }
          }
        }
        if (message.type === "complete") {
          completed = true;
          for (const track of message.result.tracks)
            audioMetadata.set(track.path, {
              audioAnalysis: analysisIsValid(track.audioAnalysis)
                ? track.audioAnalysis
                : null,
              replayGain: track.replayGain,
            });
          resolve(message.result);
        }
        if (message.type === "failure") {
          completed = true;
          reject(new Error("library-scan-failed"));
        }
      });

      worker.on("error", () => reject(new Error("library-scan-failed")));
      worker.on("exit", (code) => {
        if (analysisWorkers.get(cachePath) === worker)
          analysisWorkers.delete(cachePath);
        if (!completed && code !== 0) reject(new Error("library-scan-failed"));
      });
    });
  }

  function prepare() {
    mediaFiles = new Map();
    jingleFiles = new Map();
    mediaCloudTrackIds = new Map();
    jingleCloudTrackIds = new Map();
    audioMetadata = new Map();
    analysisWorkers = new Map();
    analysisWaiters = new Map();
    prioritizedAnalysisPath = null;
    watchedFolders = { music: null, jingles: null };
    watcherGeneration = { music: 0, jingles: 0 };
    catalogRefreshInFlight = new Set();
    catalogRefreshPending = new Set();
    catalogRefreshRetryTimers = new Map();
    pruneMissingPlaylistTracks = async () => {};
    libraryWatcher = createLibraryWatcher(
      (kind) => void refreshWatchedCatalog(kind),
      (kind) => reportLibraryWatchError(kind),
    );
  }
  function connect() {
    libraryIpc = createLibraryIpc({
      ipcMain: dependencies.core.ipcMain,
      dialog,
      mediaFiles,
      jingleFiles,
      prioritizeAnalysisPath,
      readCatalog,
      readStoredSettings: dependencies.profiles.readStoredSettings,
      saveStoredSettings: dependencies.profiles.saveStoredSettings,
      setWatchedFolder,
      sendLibraryEvent,
      scheduleCatalogRefreshRetry,
      reportLibraryWatchError,
    });
    libraryIpc.register();
    pruneMissingPlaylistTracks = libraryIpc.pruneMissingPlaylistTracks;
  }
  return {
    prepare,
    connect,
    get analysisWorkers() {
      return analysisWorkers;
    },
    get audioMetadata() {
      return audioMetadata;
    },
    get jingleCloudTrackIds() {
      return jingleCloudTrackIds;
    },
    get jingleFiles() {
      return jingleFiles;
    },
    get libraryWatcher() {
      return libraryWatcher;
    },
    get mediaCloudTrackIds() {
      return mediaCloudTrackIds;
    },
    get mediaFiles() {
      return mediaFiles;
    },
    prioritizeAnalysisPath,
    get prioritizedAnalysisPath() {
      return prioritizedAnalysisPath;
    },
    set prioritizedAnalysisPath(value) {
      prioritizedAnalysisPath = value;
    },
    recordTrackPlayed,
    scanMusicFolder,
    setWatchedFolder,
    waitForAnalysis,
  };
}
module.exports = { createCatalogRuntime };
