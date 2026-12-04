"use strict";
// Verlangt das Benötigte selbst (siehe tests/hilfen/voraussetzungen.cjs).
require("node:test").before(() => { const v = require("../../hilfen/voraussetzungen.cjs"); v.ffmpeg(); });
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs/promises");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { Worker } = require("node:worker_threads");
const { analysisIsValid } = require("../../../src/audio-analysis");

const root = path.resolve(__dirname, "../../..");
const workRoot = path.join(root, "../../build/live-studio", "test-work");
const ffmpegPath = path.join(root, "../../build/live-studio", "ffmpeg-runtime", "ffmpeg.exe");
const workerPath = path.join(root, "src", "library-worker.js");

function createMp3(filePath, seconds, extraArguments = []) {
  const result = spawnSync(ffmpegPath, [
    "-hide_banner", "-loglevel", "error", "-y",
    "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo",
    "-t", String(seconds), "-codec:a", "libmp3lame", "-q:a", "9", ...extraArguments, filePath,
  ], { windowsHide: true, encoding: "utf8" });
  if (result.error || result.status !== 0) throw new Error("Eine stille MP3-Testdatei konnte nicht erstellt werden.");
}

function scanFolder(folder, cachePath, withDecoder = false) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(workerPath, { workerData: { folder, cachePath, ...(withDecoder ? { ffmpegPath } : {}) } });
    let settled = false;
    let result;
    worker.on("message", (message) => {
      if (message.type === "complete") {
        result = message.result;
        if (withDecoder) worker.postMessage({ type: "cancel" });
      } else if (message.type === "failure") {
        settled = true;
        reject(new Error("Der Bibliotheks-Worker ist fehlgeschlagen."));
      }
    });
    worker.on("error", (error) => {
      settled = true;
      reject(error);
    });
    worker.on("exit", (code) => {
      if (settled) return;
      if (code === 0 && result) resolve(result);
      else reject(new Error("Der Bibliotheks-Worker wurde unerwartet beendet."));
    });
  });
}

async function main() {
  if (process.platform !== "win32") throw new Error("Der MP3-Cache-Test verwendet das mitgelieferte Windows-FFmpeg.");
  await fs.mkdir(workRoot, { recursive: true });
  const fixtureDirectory = await fs.mkdtemp(path.join(workRoot, "library-cache-"));
  const resolvedWorkRoot = path.resolve(workRoot) + path.sep;
  const resolvedFixture = path.resolve(fixtureDirectory);
  if (!resolvedFixture.startsWith(resolvedWorkRoot)) throw new Error("Der Testordner liegt außerhalb von work.");

  try {
    const firstPath = path.join(fixtureDirectory, "Stiller Testtitel.mp3");
    const secondPath = path.join(fixtureDirectory, "Zweiter Testtitel.mp3");
    const cachePath = path.join(fixtureDirectory, "profile", "library-music-metadata.json");
    createMp3(firstPath, 1, ["-metadata", "genre=Dream Pop"]);

    const initial = await scanFolder(fixtureDirectory, cachePath);
    assert.equal(initial.tracks.length, 1);
    assert.equal(initial.parsed, 1);
    assert.equal(initial.cached, 0);
    assert.equal(initial.cacheSaved, true);
    assert.deepEqual(initial.tracks[0].genres, ["Dream Pop"]);
    const initialDuration = initial.tracks[0].duration;
    assert.ok(Number.isFinite(initialDuration) && initialDuration > 0);

    const unchanged = await scanFolder(fixtureDirectory, cachePath);
    assert.equal(unchanged.tracks.length, 1);
    assert.equal(unchanged.parsed, 0, "Unveränderte Dateien sollen nicht erneut geparst werden.");
    assert.equal(unchanged.cached, 1);
    assert.deepEqual(unchanged.tracks[0].genres, ["Dream Pop"], "offene Genres bleiben beim Cache-Neustart erhalten");

    const oldCache = JSON.parse(await fs.readFile(cachePath, "utf8"));
    delete Object.values(oldCache.entries)[0].metadata.genres;
    await fs.writeFile(cachePath, JSON.stringify(oldCache));
    const migrated = await scanFolder(fixtureDirectory, cachePath);
    assert.equal(migrated.parsed, 1, "ein alter Cache liest die strukturierten Tags einmal nach");
    assert.deepEqual(migrated.tracks[0].genres, ["Dream Pop"]);
    assert.equal(migrated.metadataRefreshFailed, 0);
    assert.equal((await scanFolder(fixtureDirectory, cachePath)).parsed, 0, "keine wiederholte Vollprüfung unveränderter Metadaten");

    createMp3(secondPath, 1.5);
    const { synchsafe } = require("../../hilfen/ramp.fixture.cjs");
    const secondBytes = await fs.readFile(secondPath);
    const previousTagEnd = 10 + secondBytes.subarray(6, 10).reduce((size, value) => (size << 7) | value, 0);
    const genres = ["Dream Pop", "Nü Jazz / Ätherklänge", "Folk, World, & Country", "Pop; Rock"];
    const text = Buffer.concat([Buffer.from([3]), Buffer.from(genres.join("\0"), "utf8")]);
    const frame = Buffer.concat([Buffer.from("TCON"), synchsafe(text.length), Buffer.alloc(2), text]);
    await fs.writeFile(secondPath, Buffer.concat([Buffer.from([0x49, 0x44, 0x33, 4, 0, 0]), synchsafe(frame.length), frame, secondBytes.subarray(previousTagEnd)]));
    const added = await scanFolder(fixtureDirectory, cachePath);
    assert.equal(added.tracks.length, 2);
    assert.equal(added.parsed, 1, "Nur der neue Titel soll geparst werden.");
    assert.equal(added.cached, 1);
    assert.deepEqual(added.tracks.find(track => track.path === secondPath).genres, genres, "ID3v2.4-NUL trennt Werte; Satzzeichen innerhalb eines Werts bleiben erhalten");
    const multiRestart = await scanFolder(fixtureDirectory, cachePath);
    assert.deepEqual(multiRestart.tracks.find(track => track.path === secondPath).genres, genres);

    createMp3(firstPath, 3);
    const modified = await scanFolder(fixtureDirectory, cachePath);
    assert.equal(modified.tracks.length, 2);
    assert.equal(modified.parsed, 1, "Nur die geänderte Datei soll erneut geparst werden.");
    assert.equal(modified.cached, 1);
    const updatedDuration = modified.tracks.find((track) => track.path === firstPath).duration;
    assert.ok(updatedDuration > initialDuration + 1, "Die Dauer der geänderten Datei soll aktualisiert werden.");

    await fs.unlink(secondPath);
    const removed = await scanFolder(fixtureDirectory, cachePath);
    assert.equal(removed.tracks.length, 1);
    assert.equal(removed.parsed, 0);
    assert.equal(removed.cached, 1);
    const storedCache = JSON.parse(await fs.readFile(cachePath, "utf8"));
    assert.equal(Object.keys(storedCache.entries).length, 1, "Entfernte Dateien sollen aus dem Cache verschwinden.");

    const brokenPath = path.join(fixtureDirectory, "Unlesbarer Testtitel.mp3");
    await fs.writeFile(brokenPath, Buffer.alloc(0));
    const incomplete = await scanFolder(fixtureDirectory, cachePath);
    assert.equal(incomplete.skipped, 1, "eine leere MP3-Testdatei wird mit einem Dateihinweis übersprungen");
    assert.equal(incomplete.issues.length, 1);
    assert.equal(incomplete.issues[0].name, "Unlesbarer Testtitel.mp3");
    assert.equal(incomplete.issues[0].kind, "file");
    assert.match(incomplete.issues[0].reason, /MP3/);
    assert.ok(!JSON.stringify(incomplete.issues).includes(fixtureDirectory), "die Fehlerliste enthält keine absoluten Musikpfade");

    const tolerantPath = path.join(fixtureDirectory, "Toleranter Prüftitel.mp3");
    createMp3(tolerantPath, 1, ["-metadata", "title=Erhaltener Prüftitel", "-metadata", "artist=Testinterpret", "-metadata", "date=1987"]);
    const originalMp3 = await fs.readFile(tolerantPath);
    const tagEnd = 10 + originalMp3.subarray(6, 10).reduce((size, value) => (size << 7) | value, 0);
    const rejectedAdtsHeader = Buffer.from([0xff, 0xf1, 0x50, 0x80, 0, 0, 0xfc]);
    await fs.writeFile(tolerantPath, Buffer.concat([originalMp3.subarray(0, tagEnd), rejectedAdtsHeader, originalMp3.subarray(tagEnd)]));
    const fingerprint = buffer => createHash("sha256").update(buffer).digest("hex");
    const originalHash = fingerprint(await fs.readFile(tolerantPath));
    const { parseFile } = await import("music-metadata");
    await assert.rejects(parseFile(tolerantPath, { skipCovers: true }), /Invalid ADTS frame length/,
      "die synthetische MP3 reproduziert den Metadatenfehler trotz decodierbarer Audiodaten");
    const invalidPath = path.join(fixtureDirectory, "Unbrauchbarer Prüftitel.mp3");
    await fs.writeFile(invalidPath, Buffer.concat([rejectedAdtsHeader, Buffer.alloc(4096)]));

    const recovered = await scanFolder(fixtureDirectory, cachePath, true);
    const recoveredTrack = recovered.tracks.find(track => track.path === tolerantPath);
    assert.ok(recoveredTrack, "eine vollständig decodierbare MP3 darf nicht am Metadatenleser scheitern");
    assert.equal(recoveredTrack.title, "Erhaltener Prüftitel");
    assert.equal(recoveredTrack.artist, "Testinterpret");
    assert.equal(recoveredTrack.year, 1987);
    assert.ok(recoveredTrack.duration > .9);
    assert.ok(analysisIsValid(recoveredTrack.audioAnalysis), "die erfolgreiche Ersatzanalyse wird wiederverwendet");
    assert.equal(recovered.skipped, 2, "leere und nicht decodierbare Dateien bleiben ausgeschlossen");
    assert.ok(recovered.issues.some(issue => issue.name === path.basename(invalidPath)));
    assert.equal(fingerprint(await fs.readFile(tolerantPath)), originalHash, "das Einlesen verändert die Originaldatei nicht");
    const recoveredAgain = await scanFolder(fixtureDirectory, cachePath, true);
    assert.equal(recoveredAgain.cached, 2, "auch über den Ersatzweg gelesene Titel werden aus dem Cache geladen");
    assert.equal(recoveredAgain.parsed, 0);
    assert.ok(recoveredAgain.tracks.some(track => track.path === tolerantPath));
    const incompleteCache = JSON.parse(await fs.readFile(cachePath, "utf8"));
    delete incompleteCache.entries[path.resolve(tolerantPath).toLowerCase()].metadata.genres;
    await fs.writeFile(cachePath, JSON.stringify(incompleteCache));
    for (let attempt = 0; attempt < 2; attempt++) {
      const failedRefresh = await scanFolder(fixtureDirectory, cachePath);
      assert.equal(failedRefresh.metadataRefreshFailed, 1, "eine fehlgeschlagene Metadatenergänzung bleibt offen und wird erneut versucht");
      assert.equal(failedRefresh.tracks.find(track => track.path === tolerantPath).title, "Erhaltener Prüftitel", "vorhandene Angaben bleiben trotz Lesefehler erhalten");
      assert.ok(failedRefresh.issues.some(issue => issue.kind === "metadata"));
    }

    // Ein vorzeitig beendetes Einlesen behält die schon gelesenen Titel; Reihenfolge und Ergebnis bleiben stabil.
    const bulkFolder = path.join(fixtureDirectory, "viele"), bulkCache = path.join(fixtureDirectory, "viele-cache.json");
    const bulkSource = path.join(fixtureDirectory, "vorlage.mp3");
    await fs.mkdir(bulkFolder);
    createMp3(bulkSource, 1);
    const bulkNames = Array.from({ length: 700 }, (_, index) => "Titel " + String(index + 1).padStart(4, "0") + ".mp3");
    await Promise.all(bulkNames.map(name => fs.copyFile(bulkSource, path.join(bulkFolder, name))));
    await new Promise((resolve, reject) => {
      const worker = new Worker(workerPath, { workerData: { folder: bulkFolder, cachePath: bulkCache } });
      worker.on("error", reject);
      worker.on("message", message => {
        if (message.type === "progress" && message.progress.current >= 400)
          void fs.access(bulkCache).then(() => worker.terminate()).then(() => resolve(), () => {});
        if (message.type === "complete") reject(new Error("Das Einlesen wurde nicht rechtzeitig abgebrochen."));
      });
    });
    const partial = Object.keys(JSON.parse(await fs.readFile(bulkCache, "utf8")).entries).length;
    assert.ok(partial >= 200 && partial <= 700, "Abbruch behält bereits gelesene Titel: " + partial);
    const resumed = await scanFolder(bulkFolder, bulkCache);
    assert.ok(resumed.cached >= 200, "Der nächste Start nutzt die zwischengespeicherten Titel");
    assert.equal(resumed.cached + resumed.parsed, 700);
    assert.deepEqual(resumed.tracks.map(track => path.basename(track.path)), bulkNames, "Die Titelreihenfolge bleibt unverändert");

    console.log(JSON.stringify({
      initialParse: initial.parsed,
      unchangedReused: unchanged.cached,
      newlyAddedParsed: added.parsed,
      modifiedReparsed: modified.parsed,
      removedEntriesPruned: Object.keys(storedCache.entries).length === 1,
      playableMp3Recovered: true,
      recoveredTagsPreserved: true,
      undecodableFilesStillSkipped: true,
      recoveredMetadataCached: true,
      openGenresAndMultipleValues: true,
      oldCacheUpgradedOnce: true,
      originalFileUnchanged: true,
    }, null, 2));
  } finally {
    await fs.rm(fixtureDirectory, { recursive: true, force: true });
  }
}

test("Der Bibliothekscache übernimmt unveränderte Titel und liest geänderte neu ein", main);
