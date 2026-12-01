"use strict";
// Sendestart: Warnung bei leerer Warteschlange, späte Titel, Fehler und Handshake.
// Läuft im Hauptprozess der isolierten Studio-Simulation; ctx stammt aus studio-preview-session.cjs.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");

// Liefert die gemessenen Live-Start-Zeiten für die Abschlussübersicht.
async function checkLiveStart(ctx) {
  const { win, evaluate, snapshot, waitFor, waitForShow, delay, work, captureStudioPage } = ctx;
  await evaluate("(async () => { await qa.seed(0, false); qa.emitBroadcast('offline'); qa.handshakeStarts = 0; await qa.openPreparation(); document.querySelector('#broadcast-button').click(); })()");
  assert.equal(await evaluate("document.querySelector('#autodj-on-live')"), null, "der überflüssige Haken entfällt");
  assert.equal(await evaluate("document.querySelector('#start-dj')"), null, "Mixpilot wird beim Sendestart automatisch aktiviert und besitzt keine zusätzliche Schaltfläche");
  assert.deepEqual(await evaluate("qa.startDialog()"), { open: true, focused: 'cancel', count: 1 },
    "leere Warteschlange öffnet genau eine Warnung mit sicherem Tastaturfokus");
  assert.equal(await evaluate("qa.handshakeStarts"), 0, "vor der ausdrücklichen Bestätigung wird kein Stream geöffnet");
  assert.equal(await evaluate("qa.commands.some(command => ['load', 'play'].includes(command.action))"), false);
  await delay(100);
  await fs.writeFile(path.join(work, 'studio-empty-live-warning.png'), (await captureStudioPage()).toPNG());
  win.setSize(1454, 760);
  await delay(80);
  assert.equal(await evaluate("document.querySelector('#broadcast-start-dialog').scrollHeight <= document.querySelector('#broadcast-start-dialog').clientHeight + 2"), true, "Sendevorbereitung passt auch in die kleinste Fenstergröße");
  await fs.writeFile(path.join(work, 'studio-show-preparation-small.png'), (await captureStudioPage()).toPNG());
  win.setSize(1758, 920);
  await evaluate("qa.setMode('light')");
  await delay(100);
  await fs.writeFile(path.join(work, 'studio-empty-live-warning-light.png'), (await captureStudioPage()).toPNG());
  assert.equal(await evaluate("document.querySelector('#broadcast-start-dialog').scrollWidth <= document.querySelector('#broadcast-start-dialog').clientWidth"), true);
  await evaluate("qa.setMode('dark')");
  await evaluate("qa.answerStart('cancel')");
  await delay(30);
  assert.equal((await snapshot()).active, false);
  assert.equal(await evaluate("qa.handshakeStarts"), 0, "Abbrechen lässt die Sendung offline");
  assert.deepEqual((await snapshot()).queue, []);
  await evaluate("qa.openPreparation()");
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'ESC' });
  win.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'ESC' });
  await delay(50);
  assert.equal((await evaluate("qa.startDialog()")).open, false, "Escape bricht die Warnung ab");
  assert.equal(await evaluate("qa.handshakeStarts"), 0);
  await evaluate("(async () => { await qa.openPreparation(); document.querySelector('#broadcast-start-dialog').click(); })()");
  await waitForShow(state => !state.dialog && !state.editing, "Klick außerhalb beendet die Vorbereitung vollständig");
  assert.equal((await evaluate("qa.startDialog()")).open, false, "Klick außerhalb bricht ebenfalls ab");
  await evaluate("qa.startShow()");
  await waitFor(state => state.active && state.status==='Mixpilot wartet', "bewusst leer gestarteter Mixpilot wartet eingeschaltet");
  assert.equal(await evaluate("qa.handshakeStarts"), 1);
  assert.deepEqual((await snapshot()).playOrder, []);
  await evaluate("qa.refill('track-2'); qa.refill('track-3')");
  await waitFor(state => state.active && state.playOrder.length === 1 && !state.fading && !state.preparing,
    "später hinzugefügte Titel starten und belegen das freie Deck vor");
  const lateStart = await snapshot();
  assert.deepEqual(lateStart.playOrder, ['track-2']);
  assert.equal(lateStart.decks[lateStart.activeDeckName].playing, true);
  assert.equal(lateStart.decks[lateStart.activeDeckName === 'A' ? 'B' : 'A'].trackId, 'track-3');
  assert.deepEqual(lateStart.queue, ['track-3']);
  await evaluate("(async () => { await qa.seed(0, false); qa.emitBroadcast('offline'); await qa.startShow(); })()");
  await waitFor(state => state.active && /wartet/.test(state.status), "zweiter leerer Live-Start wartet");
  await evaluate("qa.addPlaylist()");
  await waitFor(state => state.playOrder.length === 1 && !state.fading && !state.preparing, "später hinzugefügte Playlist startet automatisch");
  assert.deepEqual((await snapshot()).playOrder, ['track-5']);
  assert.deepEqual((await snapshot()).queue, ['track-6', 'track-7']);
  await evaluate("(async () => { await qa.seed(1, false); qa.emitBroadcast('offline'); })()");
  await evaluate("qa.broadcastFailure = \"Error invoking remote method 'broadcast:start': Error: Test-Anmeldung abgelehnt (HTTP 401).\"; qa.startShow()");
  await delay(30);
  assert.equal(await evaluate("document.querySelector('#broadcast-status').textContent"), 'Test-Anmeldung abgelehnt (HTTP 401).',
    "Verbindungsfehler erscheinen ohne den technischen Electron-Präfix");
  await evaluate("qa.broadcastFailure = ''; qa.emitBroadcast('offline')");

  await evaluate("(async () => { await qa.seed(1, false); qa.analysisDelay = 180; qa.handshakeStarts = 0; qa.startClickAt = performance.now(); qa.firstLiveAudioAt = null; await qa.startShow(); })()");
  assert.equal(await evaluate("qa.handshakeStarts"), 1, "der Sendeserver-Handshake startet, während die Titelanalyse noch läuft");
  assert.equal((await evaluate("qa.startDialog()")).open, false, "vorbereitete Sendung startet ohne erneuten Dialog");
  await delay(35);
  assert.deepEqual((await snapshot()).playOrder, [], "der Titel wartet bis zur Handshakeannahme und zur kurzen Analysefrist");
  await waitFor(state => state.active && state.playOrder.length === 1, "Live-Start fährt nach abgeschlossener oder begrenzter Analysefrist fort");
  await evaluate("qa.liveStartMetrics.push({ analyzed: false, clickToFirstPlayMs: qa.firstLiveAudioAt - qa.startClickAt, handshakeToFirstPlayMs: qa.firstLiveAudioAt - qa.handshakeAt })");
  await evaluate("qa.stop(); qa.emitBroadcast('offline'); qa.analysisDelay = 0");

  await evaluate("(async () => { await qa.seed(1, false); qa.analysisDelay = 5; qa.analyses['track-1'] = {version:1,duration:10,cueIn:1,cueOut:9,normalizationGain:1}; qa.startClickAt = performance.now(); qa.firstLiveAudioAt = null; await qa.startShow(); })()");
  await waitFor(state => state.active && state.playOrder.length === 1, "Live-Start verwendet verfügbare Titelanalyse");
  await evaluate("qa.liveStartMetrics.push({ analyzed: true, clickToFirstPlayMs: qa.firstLiveAudioAt - qa.startClickAt, handshakeToFirstPlayMs: qa.firstLiveAudioAt - qa.handshakeAt })");
  const liveStartMetrics = await evaluate("qa.liveStartMetrics");
  assert.equal(liveStartMetrics.length, 2);
  await evaluate("qa.stop(); qa.emitBroadcast('offline')");

  await evaluate("(async () => { await qa.seed(1, false); qa.emitBroadcast('offline'); qa.emitBroadcast('connecting'); qa.emitBroadcast('live'); })()");
  await waitFor(state => state.active && state.playOrder.length === 1, "Live-Schalten startet Auto-DJ mit genau einem Titel");
  assert.notEqual((await evaluate("qa.commands.find(command => command.action === 'play')")).streamFade, true,
    "der erste Live-Titel erhält keine zusätzliche Pegelabsenkung");
  await evaluate("qa.emitBroadcast('live'); qa.emitBroadcast('reconnecting'); qa.emitBroadcast('live')");
  await delay(100);
  assert.equal((await snapshot()).playOrder.length, 1, "Live-Folgemeldung und Reconnect starten keinen zweiten Titel");
  await evaluate("(async () => { await qa.seed(2, false); qa.emitBroadcast('offline'); await qa.playManually(); await qa.startShow(); })()");
  await waitFor(state => state.active && !state.starting && !state.preparing, "Live-Start übernimmt das manuell spielende Deck");
  assert.deepEqual((await snapshot()).playOrder, ['track-1'], "ein bereits spielendes Deck wird nicht neu gestartet");
  assert.equal((await snapshot()).decks.B.trackId, 'track-2', "Auto-DJ bereitet auch nach manuellem Start den Folgetitel vor");
  assert.deepEqual((await snapshot()).queue, ['track-2'], "der laufende Titel am Listenanfang wird nur einmal übernommen");
  await evaluate("qa.emitBroadcast('live'); qa.emitBroadcast('reconnecting'); qa.emitBroadcast('live')");
  assert.deepEqual((await snapshot()).playOrder, ['track-1']);
  await evaluate("qa.emitBroadcast('offline')");
  return liveStartMetrics;
}

module.exports = { checkLiveStart };
