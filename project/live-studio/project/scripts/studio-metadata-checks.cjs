"use strict";
// Titelmetadaten der Sendung: Entdoppelung, Fehleranzeige, Wiederholung und Wiederverbindung.
// Läuft im Hauptprozess der isolierten Studio-Simulation; ctx stammt aus studio-preview-session.cjs.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");

// Die wirkliche Titelwahl und UI-Warteschlange mit langsamen/fehlerhaften Antworten prüfen.
async function checkBroadcastMetadata(ctx) {
  const { win, evaluate, snapshot, waitFor, waitForShow, delay, work, captureStudioPage } = ctx;
  await evaluate("(async () => { await qa.seed(0,false); await qa.playManually(); qa.emitBroadcast('live'); })()");
  await waitFor(state => state.metadataCalls.at(-1) === 'Studiotest - Prüftitel 1', 'Musiktitel wird übermittelt');
  await delay(30);
  const metadataCount = (await snapshot()).metadataCalls.length;
  await evaluate("for(let i=0;i<10;i++) qa.refreshMetadata()");
  await delay(30);
  assert.equal((await snapshot()).metadataCalls.length, metadataCount, 'unveränderte Titel erzeugen keine Updates');
  await evaluate("qa.holdMetadata=true; qa.changeMetadataTitle('Grüße & Weiß 🎵')");
  await waitFor(state => state.metadataCalls.length === metadataCount+1, 'Titeländerung erreicht die Schnittstelle');
  await evaluate("qa.changeMetadataTitle('Prüftitel 1'); qa.holdMetadata=false; qa.metadataResponses.shift().resolve()");
  await waitFor(state => state.metadataCalls.length === metadataCount+2, 'Rückwechsel auf vorherigen Titel wird nach verzögerter Antwort gesendet');
  assert.equal((await snapshot()).metadataCalls.at(-1), 'Studiotest - Prüftitel 1');
  await evaluate("qa.failMetadata=true; qa.changeMetadataTitle('Fehlgeschlagene Anzeige')");
  await waitFor(state => /Titelanzeige nicht aktualisiert/.test(state.metadataStatus), 'fehlende Metadatenbestätigung ist sichtbar');
  assert.equal((await evaluate("qa.showSnapshot()")).state, 'live', 'ein Metadatenfehler unterbricht keine Sendung');
  assert.equal((await snapshot()).native.A.playing, true, 'ein Metadatenfehler stoppt die Musik nicht');
  win.setSize(1454,760);
  await delay(80);
  assert.equal(await evaluate("(() => { const notice=document.querySelector('#broadcast-metadata-notice'); const box=notice.getBoundingClientRect(); const button=document.querySelector('#broadcast-button').getBoundingClientRect(); return box.height>0 && box.right<=innerWidth && notice.scrollWidth<=notice.clientWidth && button.right<=innerWidth && button.bottom<=innerHeight; })()"),true,'Metadatenfehler und Sendesteuerung bleiben bei Mindestgröße sichtbar');
  await fs.writeFile(path.join(work,'studio-metadata-warning.png'),(await captureStudioPage()).toPNG());
  win.setSize(1758,920);
  const retryCount=(await snapshot()).metadataCalls.length;
  await evaluate("qa.failMetadata=false");
  await waitFor(state => state.metadataCalls.length === retryCount+1 && !/Titelanzeige nicht aktualisiert/.test(state.metadataStatus), 'automatische Wiederholung bestätigt den Titel und entfernt den Hinweis', 20000);
  await evaluate("qa.emitBroadcast('reconnecting'); qa.emitBroadcast('live')");
  await waitFor(state => state.metadataCalls.length === retryCount+2, 'derselbe Titel wird nach Wiederverbindung erneut gesendet');
  await evaluate("qa.holdMetadata=true; qa.changeMetadataTitle('Verzögerter Titel')");
  await waitFor(state => state.metadataCalls.length === retryCount+3, 'verzögerte Anfrage ist aktiv');
  await evaluate("qa.emitBroadcast('offline'); qa.holdMetadata=false; qa.emitBroadcast('live')");
  await waitFor(state => state.metadataCalls.length === retryCount+4, 'neue Verbindung wartet nicht auf alte Anfrage');
  await evaluate("qa.metadataResponses.shift().reject(new Error('Veraltete Antwort'))");
  await delay(30);
  assert.doesNotMatch((await snapshot()).metadataStatus,/Titelanzeige nicht aktualisiert/,'verspätete Fehler einer früheren Verbindung bleiben wirkungslos');
  await evaluate("qa.emitBroadcast('offline'); qa.stop()");
}

module.exports = { checkBroadcastMetadata };
