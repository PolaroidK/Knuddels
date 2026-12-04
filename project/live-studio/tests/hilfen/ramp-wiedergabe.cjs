"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { projectRamp } = require("../../src/ramp-contract");

// Echte Wiedergabeprüfung mit unveränderten Kopien der empfangenen Aufnahme.
// Es werden weder Ramp-Marken erfunden noch Daten in den Quellbestand geschrieben.
async function auditRampPlayback({ page, inspector, until, sleep, work, recipient, expected, appRoot, closeSetup }) {
  const folder = path.join(work, "playback-copies");
  await fs.mkdir(folder);
  const bytes = await fs.readFile(recipient);
  for (const name of ["Empfangen A.mp3", "Empfangen B.mp3"])
    await fs.writeFile(path.join(folder, name), bytes);
  const control = path.join(folder, "Unmarkierte Gegenprobe.mp3");
  const made = spawnSync(path.join(appRoot, "resources/audio-engine/ffmpeg/ffmpeg.exe"), [
    "-v", "error", "-f", "lavfi", "-i", "sine=frequency=550:duration=12", "-ac", "2",
    "-metadata", "title=Unmarkierte Gegenprobe", "-y", control,
  ], { windowsHide: true });
  assert.equal(made.status, 0, String(made.stderr));
  async function importFolder(directory) {
    await inspector.evaluate(`globalThis.rampTestMusicFolder=${JSON.stringify(directory)}`);
    const catalog = await page.evaluate("window.mischwerk.chooseMusicFolder()");
    await page.reload(); await closeSetup();
    return catalog;
  }
  const catalog = await importFolder(folder);
  const marked = catalog.tracks.filter(track => track.ramp?.audioSha256 === expected.audioSha256);
  const unknown = catalog.tracks.find(track => !track.ramp);
  assert.equal(marked.length, 2); assert.ok(unknown);
  await page.evaluate(`Promise.all([studio.playback.loadTrack('A',${JSON.stringify(marked[0].id)},false),studio.playback.loadTrack('B',${JSON.stringify(marked[1].id)},false)])`);
  await until(() => page.evaluate("rampNativeStatus?.decks.every(deck=>deck.loaded && deck.duration>0)"), "Decks für nativen Übergang nicht geladen");
  await page.evaluate("globalThis.rampNativeFadeEnds=[];window.mischwerk.onAudioEvent(event=>{if(event.type==='crossfade-ended')rampNativeFadeEnds.push(event.fadeId)})");
  await page.evaluate("document.querySelector('#deck-a-play').click()");
  await until(() => page.evaluate("rampNativeStatus?.decks.some(deck=>deck.deck==='A' && deck.playing && deck.position>.1)"), "Ausgehende Wiedergabe fehlt");
  const cueIn = Math.min(.5, marked[1].duration / 4);
  const fadeId = "ramp-native-audit-" + Date.now();
  await page.evaluate(`window.mischwerk.audioCommand({action:'crossfade',outgoing:'A',incoming:'B',durationMs:1000,cueIn:${cueIn},fadeId:${JSON.stringify(fadeId)}})`);
  const samples = [];
  await until(async () => {
    const sample = await page.evaluate("({revision:rampNativeRevision,native:rampNativeStatus.decks,values:['A','B'].map(name=>document.querySelector('#deck-'+name.toLowerCase()+'-ramp output').textContent)})");
    if (sample.native.every(deck => deck.playing && deck.fadeProgress > 0 && deck.fadeProgress < 1)
        && samples.at(-1)?.revision !== sample.revision) {
      for (const [index, name] of ["A", "B"].entries()) {
        const deck = sample.native.find(deck => deck.deck === name);
        assert.equal(sample.values[index], projectRamp(expected, deck.position, deck.duration).value,
          "Überblendung verwendet je Deck die ursprüngliche native Dateiposition");
      }
      samples.push(sample);
    }
    return samples.length >= 2;
  }, "Keine prüfbaren nativen Überblendungspositionen", 5000);
  const firstIncoming = samples[0].native.find(deck => deck.deck === "B");
  assert.ok(firstIncoming.position >= cueIn - .1, "Cue-In ist Teil der absoluten Dateiposition");
  await until(() => page.evaluate(`rampNativeFadeEnds.includes(${JSON.stringify(fadeId)})`), "Nativer Übergang endet nicht");
  await until(() => page.evaluate("rampNativeStatus.decks.some(deck=>deck.deck==='A' && !deck.playing) && rampNativeStatus.decks.some(deck=>deck.deck==='B' && deck.playing)"), "Nativer Deckwechsel fehlt");
  await page.evaluate("document.querySelector('#deck-b-play').click()");
  await until(() => page.evaluate("!studio.playback.decks.B.playing"), "Eingehendes Deck pausiert nicht");
  const beforeUnknown = await page.evaluate("rampNativeRevision");
  assert.equal(await page.evaluate(`studio.playback.loadTrack('A',${JSON.stringify(unknown.id)},false)`), true, "Gegenprobe lässt sich laden");
  const nativeDuration = await page.evaluate("studio.playback.decks.A.duration");
  await until(() => page.evaluate(`rampNativeRevision>${beforeUnknown} && rampNativeStatus.decks.some(deck=>deck.deck==='A' && deck.loaded && Math.abs(deck.duration-${nativeDuration})<.001)`), "Neue unmarkierte Aufnahme nicht bestätigt");
  assert.equal(await page.evaluate("document.querySelector('#deck-a-ramp output').textContent"), "—", "Trackwechsel übernimmt keine fremde Ramp");
  await page.evaluate(`studio.playback.loadTrack('A',${JSON.stringify(marked[0].id)},false)`);
  await until(() => page.evaluate(`studio.playback.decks.A.trackId===${JSON.stringify(marked[0].id)} && studio.playback.decks.A.position===0`), "Erneutes Laden setzt die Dateiposition nicht zurück");
  const restored = await page.evaluate("({deck:studio.playback.decks.A,value:document.querySelector('#deck-a-ramp output').textContent})");
  assert.equal(restored.value, projectRamp(expected, restored.deck.position, restored.deck.duration).value);
  await page.evaluate("Promise.all([studio.playback.unloadDeck('A'),studio.playback.unloadDeck('B')])");
  assert.deepEqual(await fs.readFile(recipient), bytes, "Erweiterte Wiedergabeprüfung verändert keine gelieferte Datei");
  for (const name of ["Empfangen A.mp3", "Empfangen B.mp3"])
    assert.deepEqual(await fs.readFile(path.join(folder, name)), bytes, "Empfangene Ramp bleibt bytegleich");
  await importFolder(path.dirname(recipient));
  await sleep(100);
  return { nativeCueInSeconds: cueIn, nativeCrossfade: true, distinctNativeSamples: samples.length,
    absolutePositionWithoutDoubleCueSubtraction: true, trackChangeClearsRamp: true,
    reloadingResetsPosition: true, receivedCopiesByteIdentical: true };
}
module.exports = { auditRampPlayback };
