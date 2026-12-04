"use strict";

const fs = require("node:fs");
const path = require("node:path");

function createLibraryWatcher(onChange, onError = () => {}, debounceMs = 700, options = {}) {
  const watches = new Map();
  const generations = new Map();
  const timers = new Map();
  const pollTimers = new Map();
  const snapshots = new Map();
  const failedSnapshots = new Set();
  const pollIntervalMs = options.pollIntervalMs ?? 60_000;
  const readSnapshot = options.readSnapshot || snapshotFolder;
  const createWatch = options.watch || fs.watch;

  function scheduleCheck(kind, check) {
    clearTimeout(timers.get(kind));
    timers.set(kind, setTimeout(() => {
      timers.delete(kind);
      void check();
    }, debounceMs));
  }

  function stop(kind) {
    generations.set(kind, (generations.get(kind) || 0) + 1);
    clearTimeout(timers.get(kind));
    timers.delete(kind);
    clearInterval(pollTimers.get(kind));
    pollTimers.delete(kind);
    snapshots.delete(kind);
    failedSnapshots.delete(kind);
    watches.get(kind)?.close();
    watches.delete(kind);
  }

  function watch(kind, folder) {
    stop(kind);
    if (typeof folder !== "string" || folder.length === 0) return;
    const generation = (generations.get(kind) || 0) + 1;
    generations.set(kind, generation);

    const isCurrent = () => generations.get(kind) === generation;
    let checking = false;
    let checkPending = false;
    let revision = 0;
    async function checkSnapshot() {
      if (!isCurrent()) return;
      if (checking) { checkPending = true; return; }
      checking = true;
      try {
        do {
          checkPending = false;
          const readingRevision = revision;
          try {
            const next = await readSnapshot(folder);
            if (!isCurrent()) return;
            if (readingRevision !== revision) { checkPending = true; continue; }
            const previous = snapshots.get(kind);
            const recovered = failedSnapshots.delete(kind);
            snapshots.set(kind, next);
            if ((previous !== undefined && previous !== next) || recovered) onChange(kind);
          } catch (error) {
            if (!isCurrent()) return;
            failedSnapshots.add(kind);
            onError(kind, error);
          }
        } while (checkPending && isCurrent());
      } finally { checking = false; }
    }
    void checkSnapshot();

    try {
      const watcher = createWatch(folder, { recursive: true }, (eventType, filename) => {
        if (!isCurrent()) return;
        if (filename && path.extname(filename.toString()).toLowerCase() !== ".mp3" && eventType !== "rename") return;
        revision += 1;
        scheduleCheck(kind, checkSnapshot);
      });
      watcher.on("error", (error) => {
        if (!isCurrent()) return;
        if (watches.get(kind) === watcher) watches.delete(kind);
        watcher.close();
        onError(kind, error);
      });
      watches.set(kind, watcher);
    } catch (error) {
      onError(kind, error);
    }

    const pollTimer = setInterval(() => void checkSnapshot(), pollIntervalMs);
    pollTimer.unref?.();
    pollTimers.set(kind, pollTimer);
  }

  function close() {
    for (const kind of new Set([...watches.keys(), ...timers.keys(), ...pollTimers.keys()])) stop(kind);
  }

  return Object.freeze({ watch, close });
}

async function snapshotFolder(folder) {
  const entries = [];
  async function visit(directory, isRoot = false) {
    let children;
    try {
      children = await fs.promises.readdir(directory, { withFileTypes: true });
    } catch (error) {
      if (!isRoot && error.code === "ENOENT") return;
      throw error;
    }
    for (const child of children) {
      const fullPath = path.join(directory, child.name);
      if (child.isDirectory()) await visit(fullPath);
      else if (child.isFile() && path.extname(child.name).toLowerCase() === ".mp3") {
        let stat;
        try {
          stat = await fs.promises.stat(fullPath);
        } catch (error) {
          if (error.code === "ENOENT") continue;
          throw error;
        }
        entries.push(`${path.relative(folder, fullPath).toLowerCase()}\0${stat.size}\0${stat.mtimeMs}\0${stat.ctimeMs}`);
      }
    }
  }
  await visit(folder, true);
  entries.sort();
  return entries.join("\n");
}

module.exports = { createLibraryWatcher };
