const { createUserError } = require("./user-errors");
const fs = require("node:fs/promises");
const path = require("node:path");
const { parentPort, workerData } = require("node:worker_threads");
const { cacheKey, canReuse, readCache, writeCache } = require("./library-metadata-cache");
const { analyzeAudioFile, analysisIsValid, replayGain } = require("./audio-analysis");
const { readRampMetadata } = require("./ramp-metadata");
const READ_CONCURRENCY = 4;
const scanAborts = new Set();
let analysisQueue = [], cancelled = false, analysisAbort, currentAnalysisTrack = null;
let prioritizedAnalysisPath = workerData.prioritizedAnalysisPath || null;
if (workerData.ffmpegPath) parentPort.on("message", message => {
  if (message.type === "cancel") { cancelled = true; analysisAbort?.abort(); for (const abort of scanAborts) abort.abort(); }
  if (message.type === "prioritize") {
    prioritizedAnalysisPath = message.path;
    const index = analysisQueue.findIndex(track => track.path === message.path);
    if (index > 0) analysisQueue.unshift(...analysisQueue.splice(index, 1));
    if (currentAnalysisTrack && currentAnalysisTrack.path !== message.path) {
      analysisAbort?.abort();
      if (!analysisQueue.some(track => track.path === currentAnalysisTrack.path)) analysisQueue.push(currentAnalysisTrack);
    }
  }
});

function recordIssue(issues, filePath, kind, error) {
  if (issues.length >= 200) return;
  const reason = error?.code === "EMPTY_FILE" ? "Die MP3-Datei ist leer."
    : error?.code === "ENOENT" ? "Wurde verschoben oder entfernt."
    : ["EACCES", "EPERM"].includes(error?.code) ? "Kein Zugriff. Prüfe die Dateiberechtigungen."
      : error?.code === "EBUSY" ? "Wird gerade von einem anderen Programm verwendet."
        : kind === "metadata" ? "Neue Metadaten konnten nicht gelesen werden. Vorhandene Angaben bleiben erhalten."
          : kind === "directory" ? "Der Ordner konnte nicht gelesen werden."
          : "Die Datei konnte nicht als MP3 gelesen oder erkannt werden.";
  issues.push({ name: path.relative(workerData.folder, filePath) || path.basename(filePath), kind, reason });
}

async function collectMp3Files(directory, files, skippedDirectories, issues) {
  let entries;
  try {
    entries = await fs.readdir(directory, { withFileTypes: true });
  } catch (error) {
    skippedDirectories.count += 1;
    recordIssue(issues, directory, "directory", error);
    return;
  }

  entries.sort((left, right) =>
    left.name.localeCompare(right.name, "de", { numeric: true, sensitivity: "base" }),
  );

  for (const entry of entries) {
    const filePath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      await collectMp3Files(filePath, files, skippedDirectories, issues);
    } else if (entry.isFile() && path.extname(entry.name).toLowerCase() === ".mp3") {
      files.push(filePath);
    }
  }
}

function fallbackTitle(filePath) {
  return path.basename(filePath, path.extname(filePath)).replace(/[._]+/g, " ").trim();
}

function releaseYear(common) {
  for (const value of [common.year, common.originalyear]) {
    if (Number.isInteger(value) && value >= 1800 && value <= 2200) return value;
  }
  for (const value of [common.originaldate, common.releasedate, common.date]) {
    const match = String(value || "").match(/(?:^|\D)((?:18|19|20|21)\d{2})(?:\D|$)/);
    if (match) return Number(match[1]);
  }
  return null;
}

async function readMetadata(filePath, parseFile) {
  let partial;
  try {
    return await parseFile(filePath, { skipCovers: true, observer: update => { partial = update.metadata; } });
  } catch (error) {
    if (!workerData.ffmpegPath || cancelled || ["ENOENT", "EACCES", "EPERM", "EBUSY"].includes(error?.code)) throw error;
    // Ein Fehler im Metadatenleser beweist keinen Audiofehler. Den Titel nur nach
    // erfolgreicher vollständiger Decodierung übernehmen und gelesene Tags erhalten.
    const scanAbort = new AbortController();
    scanAborts.add(scanAbort);
    let audioAnalysis;
    try { audioAnalysis = await analyzeAudioFile(workerData.ffmpegPath, filePath, undefined, scanAbort.signal); }
    finally { scanAborts.delete(scanAbort); }
    if (!analysisIsValid(audioAnalysis)) throw error;
    return { native: partial?.native || {}, common: partial?.common || {}, format: { duration: audioAnalysis.duration }, audioAnalysis };
  }
}

async function scan() {
  parentPort.postMessage({ type: "progress", progress: { phase: "searching" } });
  const files = [];
  const skippedDirectories = { count: 0 };
  const issues = [];
  const tracks = [];
  let skipped = 0;
  let cachedCount = 0;
  let parsedCount = 0;
  let metadataRefreshFailed = 0;

  await collectMp3Files(workerData.folder, files, skippedDirectories, issues);
  const oldCache = await readCache(workerData.cachePath);
  const nextCache = {};
  const { parseFile } = await import("music-metadata");
  parentPort.postMessage({
    type: "progress",
    progress: { phase: "reading", current: 0, total: files.length, skipped: 0, cached: 0 },
  });

  let finished = 0, unsaved = 0, saving = Promise.resolve();
  async function readFile(index) {
    const filePath = files[index];
    let fresh = false;
    try {
      const stats = await fs.stat(filePath);
      if (stats.size === 0) throw Object.assign(createUserError("empty"), { code: "EMPTY_FILE" });
      const key = cacheKey(filePath);
      const cachedEntry = oldCache[key];
      let metadata;
      if (canReuse(cachedEntry, stats)) {
        metadata = { ...cachedEntry.metadata };
        cachedCount += 1;
        // Altdaten-Ergänzung: Zwischenspeicher ohne year, ramp oder genres werden beim Einlesen ergänzt.
        if (!Object.hasOwn(metadata, "year") || !Object.hasOwn(metadata, "ramp") || !Array.isArray(metadata.genres)) {
          try {
            const parsed = await readMetadata(filePath, parseFile);
            const genres = (parsed.common.genre || []).filter(value => typeof value === "string");
            const ramp = await readRampMetadata(filePath, parsed.native, () => cancelled);
            Object.assign(metadata, { year: releaseYear(parsed.common), genres, genre: genres.join(", ") || "—" }, ramp);
            parsedCount += 1;
            fresh = true;
          } catch (error) {
            // Vorhandene Daten behalten; fehlende Felder bleiben für den nächsten
            // Einlesevorgang offen, damit ein Teilfehler nicht als Migration gilt.
            metadataRefreshFailed += 1;
            recordIssue(issues, filePath, "metadata", error);
          }
        }
      } else {
        const parsed = await readMetadata(filePath, parseFile);
        const common = parsed.common;
        metadata = {
          title: common.title || fallbackTitle(filePath),
          artist: common.artist || common.artists?.join(", ") || "Unbekannter Interpret",
          album: common.album || "—",
          genre: common.genre?.join(", ") || "—",
          genres: (common.genre || []).filter(value => typeof value === "string"),
          duration: Number.isFinite(parsed.format.duration) ? parsed.format.duration : null,
          year: releaseYear(common),
          replayGain: replayGain(common),
        };
        Object.assign(metadata, await readRampMetadata(filePath, parsed.native, () => cancelled));
        if (parsed.audioAnalysis) metadata.audioAnalysis = parsed.audioAnalysis;
        parsedCount += 1;
        fresh = true;
      }
      tracks[index] = { path: filePath, fileSize: stats.size, ...metadata };
      nextCache[key] = {
        size: stats.size,
        mtimeMs: stats.mtimeMs,
        ctimeMs: stats.ctimeMs,
        metadata,
      };
    } catch (error) {
      skipped += 1;
      recordIssue(issues, filePath, "file", error);
    }

    finished += 1;
    // Bereits gelesene Titel zwischenspeichern: ein vorzeitig beendetes Programm beginnt nicht von vorn.
    if (fresh && (unsaved += 1) >= 200) {
      unsaved = 0;
      const snapshot = { ...oldCache, ...nextCache };
      saving = saving.then(() => writeCache(workerData.cachePath, snapshot));
    }
    if (finished % 20 === 0 || finished === files.length) {
      parentPort.postMessage({
        type: "progress",
        progress: {
          phase: "reading",
          current: finished,
          total: files.length,
          skipped,
          cached: cachedCount,
        },
      });
    }
  }

  // Wenige Dateien gleichzeitig: schneller bei vielen geänderten Titeln, ohne Datenträger und Prozessor zu überlasten.
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(READ_CONCURRENCY, files.length) }, async () => {
    while (next < files.length) await readFile(next++);
  }));
  await saving;
  const readTracks = tracks.filter(Boolean);
  const cacheSaved = await writeCache(workerData.cachePath, nextCache);
  parentPort.postMessage({
    type: "complete",
    result: {
      tracks: readTracks,
      skipped: skipped + skippedDirectories.count + metadataRefreshFailed,
      issues,
      total: files.length,
      cached: cachedCount,
      parsed: parsedCount,
      metadataRefreshFailed,
      cacheSaved,
    },
  });
  if (workerData.ffmpegPath) {
    analysisQueue = readTracks.filter(track => !analysisIsValid(track.audioAnalysis));
    const priorityIndex = analysisQueue.findIndex(track => track.path === prioritizedAnalysisPath);
    if (priorityIndex > 0) analysisQueue.unshift(...analysisQueue.splice(priorityIndex, 1));
    let updated = 0;
    while (analysisQueue.length && !cancelled) {
      const track = analysisQueue.shift();
      currentAnalysisTrack = track;
      parentPort.postMessage({ type: "analysis-start", path: track.path });
      analysisAbort = new AbortController();
      const analysis = await analyzeAudioFile(workerData.ffmpegPath, track.path, track.duration, analysisAbort.signal);
      currentAnalysisTrack = null;
      if (cancelled) break;
      const key = cacheKey(track.path), entry = nextCache[key];
      const currentStats = await fs.stat(track.path).catch(() => null);
      if (analysis && currentStats && canReuse(entry, currentStats)) {
        entry.metadata.audioAnalysis = analysis;
        if (!(entry.metadata.duration > 0)) entry.metadata.duration = analysis.duration;
        parentPort.postMessage({ type: "analysis", path: track.path, analysis });
        if (++updated % 10 === 0) await writeCache(workerData.cachePath, nextCache);
      } else parentPort.postMessage({ type: "analysis", path: track.path, analysis: null });
    }
    if (updated % 10 !== 0) await writeCache(workerData.cachePath, nextCache);
    parentPort.close();
  }
}

scan().catch(() => parentPort.postMessage({ type: "failure" }));
