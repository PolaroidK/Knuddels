"use strict";
// Verlangt das Benötigte selbst (siehe tests/hilfen/voraussetzungen.cjs).
require("node:test").before(() => { const v = require("../../hilfen/voraussetzungen.cjs"); v.ffmpeg(); });
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs/promises");
const path = require("node:path");
const { Worker } = require("node:worker_threads");
const { analyzeAudioFile, analysisIsValid, replayGain, DEFAULT_NORMALIZATION_GAIN } = require("../../../src/audio-analysis");
const { createTransitionPlan } = require("../../../src/smart-crossfade");
const { normalizeDuckingDb } = require("../../../src/microphone-settings");
const root = path.resolve(__dirname, "../../..");
const workRoot = path.join(root, "../../build/live-studio", "test-work");
const ffmpeg = path.join(root, "../../build/live-studio", "ffmpeg-runtime", "ffmpeg.exe");

function createFile(filePath, filter, source = "sine=frequency=440:sample_rate=48000:duration=12", metadata = {}) {
  const result = spawnSync(ffmpeg, ["-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", source,
    "-af", filter, "-ac", "2", "-codec:a", "libmp3lame", "-q:a", "3",
    ...Object.entries(metadata).flatMap(([key, value]) => ["-metadata", `${key}=${value}`]), "-y", filePath], { windowsHide: true });
  assert.equal(result.status, 0, "synthetische Testdatei wird erzeugt");
}
function scan(folder, cachePath) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(path.join(root, "src", "library-worker.js"), { workerData: { folder, cachePath, ffmpegPath: ffmpeg } });
    let catalog, started = 0, analyzed = 0, completeBeforeAnalysis = false;
    worker.on("message", message => {
      if (message.type === "complete") { catalog = message.result; completeBeforeAnalysis = started === 0; }
      if (message.type === "analysis-start") started++;
      if (message.type === "analysis" && message.analysis) analyzed++;
      if (message.type === "failure") reject(new Error("Der Analyse-Worker ist fehlgeschlagen."));
    });
    worker.on("error", reject);
    worker.on("exit", code => code === 0 && catalog ? resolve({ catalog, started, analyzed, completeBeforeAnalysis }) : reject(new Error("Der Analyse-Worker wurde vorzeitig beendet.")));
  });
}

test("Die Audioanalyse erkennt Einsatz, Ende und natürliche Blenden synthetischer Titel", async () => {
  await fs.mkdir(workRoot, { recursive: true });
  const directory = await fs.mkdtemp(path.join(workRoot, "audio-analysis-"));
  try {
    const hard = path.join(directory, "Harter Einstieg.mp3"), fadeOut = path.join(directory, "Langer Ausklang.mp3"), fadeIn = path.join(directory, "Sanfter Einstieg.mp3");
    createFile(hard, "volume=2,adelay=2000:all=1,apad=pad_dur=2");
    createFile(fadeOut, "volume=2,afade=t=out:st=6:d=6,adelay=2000:all=1,apad=pad_dur=2");
    createFile(fadeIn, "volume=2,afade=t=in:st=0:d=6,adelay=2000:all=1,apad=pad_dur=2");
    const first = await scan(directory, path.join(directory, "profile", "cache.json"));
    assert.equal(first.completeBeforeAnalysis, true, "die Bibliothek wird vor der vollständigen Audioanalyse benutzbar");
    assert.equal(first.analyzed, 3);
    const second = await scan(directory, path.join(directory, "profile", "cache.json"));
    assert.equal(second.started, 0, "unveränderte Titel werden nicht erneut analysiert");
    const byName = new Map(second.catalog.tracks.map(track => [path.basename(track.path), track.audioAnalysis]));
    const a = byName.get("Harter Einstieg.mp3"), b = byName.get("Langer Ausklang.mp3"), c = byName.get("Sanfter Einstieg.mp3");
    assert.equal(analysisIsValid(a), true);
    assert.equal(a.version, 2);
    assert.equal(a.outroFadeSeconds, 0, "ein harter Schluss wird nicht als natürlicher Ausklang gewertet");
    assert.ok(Math.abs(a.cueIn - 2) < .15 && Math.abs(a.cueOut - 14) < .15, JSON.stringify(a));
    assert.ok(Math.abs(a.integratedLufs + 20 * Math.log10(a.normalizationGain) + 18) < .2, "der gespeicherte Analysewert bleibt rechnerisch gültig, ohne den Wiedergabepegel zu verändern");
    const hardPlan = createTransitionPlan({ duration: 16, audioAnalysis: a }, { duration: 16, position: 0, audioAnalysis: a }, 8);
    const softPlan = createTransitionPlan({ duration: 16, audioAnalysis: b }, { duration: 16, position: 0, audioAnalysis: c }, 8);
    assert.ok(softPlan.seconds > hardPlan.seconds + 1, JSON.stringify({ hardPlan, softPlan, b, c }));
    assert.equal(softPlan.endAt, b.cueOut); assert.equal(softPlan.cueIn, c.cueIn);
    assert.ok(softPlan.seconds <= 8);
    assert.equal(hardPlan.seconds, 0, "ein harter Schluss bleibt ohne vorzeitige Überlappung erhalten");
    assert.equal(softPlan.naturalOutgoing, true);
    assert.equal(softPlan.naturalIncoming, true);
    const limited = createTransitionPlan({ duration: 16, audioAnalysis: b }, { duration: 16, position: 0, audioAnalysis: c }, 1);
    assert.equal(limited.seconds, 1, "der Regler begrenzt die erkannte Übergangszeit");
    const hardNext = createTransitionPlan({ duration: 16, audioAnalysis: b }, { duration: 16, position: 0, audioAnalysis: a }, 3);
    assert.ok(hardNext.seconds > 0 && hardNext.seconds <= 1.5);
    const longHard = { ...a, duration: 3600, cueIn: 0, cueOut: 3600 };
    assert.equal(createTransitionPlan({ duration: 3600, audioAnalysis: longHard }, { duration: 16, position: 0, audioAnalysis: c }, 3).seconds, 0);
    assert.equal(createTransitionPlan({ duration: 16, audioAnalysis: b }, { duration: 16, position: 0, isJingle: true }, 3).seconds, 0);
    const cachePath = path.join(directory, "profile", "cache.json");
    const legacyCache = JSON.parse(await fs.readFile(cachePath, "utf8"));
    for (const entry of Object.values(legacyCache.entries)) entry.metadata.audioAnalysis.version = 1;
    await fs.writeFile(cachePath, JSON.stringify(legacyCache));
    const migrated = await scan(directory, cachePath);
    assert.equal(migrated.started, 3, "die neue Ausklangerkennung ersetzt alte Analysen");
    assert.equal(migrated.catalog.parsed, 0, "Titel und Tags bleiben beim Analyseupdate im Cache erhalten");
    createFile(hard, "volume=1,adelay=2000:all=1,apad=pad_dur=2");
    const changed = await scan(directory, path.join(directory, "profile", "cache.json"));
    assert.equal(changed.started, 1, "nur geänderte Titel werden erneut analysiert");
    const unknownDuration = await analyzeAudioFile(ffmpeg, hard, null);
    assert.equal(analysisIsValid(unknownDuration), true, "Dateien ohne bekannte Metadaten-Dauer werden ebenfalls analysiert");
    const anti = path.join(directory, "Gegenphasig.mp3");
    createFile(anti, "volume=2,pan=stereo|c0=c0|c1=-1*c0,adelay=2000:all=1,apad=pad_dur=2");
    const antiAnalysis = await analyzeAudioFile(ffmpeg, anti, 16);
    assert.ok(antiAnalysis.cueIn < 2.15 && antiAnalysis.cueOut > 13.85, "gegenphasiges Stereo wird nicht als Stille gewertet");
    const silent = path.join(directory, "Stille.mp3");
    createFile(silent, "anull", "anullsrc=r=48000:cl=stereo:d=2");
    const silence = await analyzeAudioFile(ffmpeg, silent, 2);
    assert.equal(silence.silent, true); assert.equal(silence.normalizationGain, 1);
    assert.equal(replayGain({ replaygain_track_gain: { dB: -6 }, replaygain_track_peak: 1 }), Math.pow(10, -.3));
    assert.equal(DEFAULT_NORMALIZATION_GAIN, 1, "der Startpegel entspricht 100 % des Originalsignals");
    const tagged = path.join(directory, "ReplayGain.mp3");
    createFile(tagged, "anull", "sine=frequency=440:sample_rate=48000:duration=2", { REPLAYGAIN_TRACK_GAIN: "-6.0 dB", REPLAYGAIN_TRACK_PEAK: "1.0" });
    const { parseFile } = await import("music-metadata");
    assert.ok(Math.abs(replayGain((await parseFile(tagged)).common) - Math.pow(10, -.3)) < 1e-6, "ReplayGain wird aus echten MP3-Tags übernommen");
    const ending = path.join(directory, "Innere Pause.mp3");
    createFile(ending, "volume=2,volume='if(between(t,11.6,11.8),0,1)':eval=frame");
    const endingAnalysis = await analyzeAudioFile(ffmpeg, ending, 12);
    assert.ok(endingAnalysis.cueOut > 11.95, "ein kurzer hörbarer Schluss nach einer inneren Pause bleibt erhalten");
    assert.equal(normalizeDuckingDb({ ducking: .45 }), -14);
    assert.equal(normalizeDuckingDb({ duckingDb: -20, ducking: .45 }), -20);
    assert.equal(normalizeDuckingDb({}), -14);
    assert.equal(normalizeDuckingDb({ duckingDb: -99 }), -30);
    console.log(JSON.stringify({ analysisCacheReused: second.started === 0, catalogReadyBeforeAnalysis: true,
      cueInSeconds: a.cueIn, cueOutSeconds: a.cueOut, hardTransitionSeconds: hardPlan.seconds,
      softTransitionSeconds: softPlan.seconds, naturalFadesNotFadedTwice: true, hardEndingsPreserved: true,
      legacyAnalysisUpdatedWithoutMetadataScan: true, normalizedLufs: a.integratedLufs + 20 * Math.log10(a.normalizationGain),
      antiphaseStereoSupported: true, silentFilesNotSkipped: true, changedFileInvalidatesAnalysis: true,
      unknownMetadataDurationSupported: true, replayGainTagsRead: true, finalNotesAfterPausePreserved: true, legacyDuckingBecomesDb: true }, null, 2));
  } finally {
    if (!path.resolve(directory).startsWith(path.resolve(workRoot) + path.sep)) throw new Error("Ungültiger Testordner.");
    await fs.rm(directory, { recursive: true, force: true });
  }
});
