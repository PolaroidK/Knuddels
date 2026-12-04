"use strict";
// Sendeablauf mit AutoDJ-Wartezeit, Intro, Outro und fehlenden Jingles.
// Läuft im Hauptprozess der isolierten Studio-Simulation; ctx stammt aus studio-preview-session.cjs.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");

// Vorgemerkter AutoDJ-Start verwendet denselben Intro-/Mixpilot-Ablauf.
async function checkAutoDjCountdown(ctx) {
  const { win, evaluate, snapshot, waitFor, waitForShow, delay, work, captureStudioPage } = ctx;
  await evaluate("(async () => { await qa.seed(2, false); qa.seedJingles(); qa.waitForAutoDj=true; qa.manualJingleEnd=true; qa.handshakeStarts=0; await qa.prepareShow('intro', 'outro'); document.querySelector('#broadcast-button').click(); })()");
  await waitForShow(state => /Sendestart abbrechen/.test(state.label), 'AutoDJ-Countdown ist abbrechbar');
  assert.equal(await evaluate("document.querySelector('#broadcast-start-notice').hidden"), false);
  assert.equal(await evaluate("document.querySelector('#broadcast-start-countdown').textContent"), 'Sendestart in 1:23');
  assert.equal(await evaluate("qa.handshakeStarts"), 0);
  assert.equal(await evaluate("qa.commands.some(c=>c.action==='jingle-play')"), false, 'während der Wartezeit beginnt kein Intro');
  assert.equal((await snapshot()).active, false);
  assert.equal(await evaluate("document.querySelector('#station-state-label').textContent"), 'WARTET …');
  await evaluate("qa.broadcast({status:'connecting',autoDjWait:{refreshing:true,remainingSeconds:null,retryRemainingSeconds:18}})");
  assert.match(await evaluate("document.querySelector('#broadcast-start-track').textContent"), /automatisch erneut abgefragt/);
  assert.equal(await evaluate("document.querySelector('#broadcast-start-countdown').textContent"), 'Statusabgleich · noch 18 s');
  assert.equal(await evaluate("qa.handshakeStarts"), 0);
  assert.match((await evaluate("qa.showSnapshot()")).label, /Sendestart abbrechen/);
  win.webContents.invalidate(); await delay(120);
  await fs.writeFile(path.join(work, 'studio-auto-dj-refresh.png'), (await captureStudioPage()).toPNG());
  await evaluate("qa.broadcast({status:'connecting',autoDjWait:{remainingSeconds:83,title:'Testinterpret – Grüße vom AutoDJ'}})");
  for (const mode of ['dark', 'light']) {
    win.setSize(1454, 760); await evaluate(`qa.setMode('${mode}')`); await delay(100);
    assert.equal(await evaluate("(()=>{const e=document.querySelector('#broadcast-start-notice'),r=e.getBoundingClientRect();return e.scrollWidth<=e.clientWidth && r.left>=0 && r.right<=innerWidth;})()"), true);
    await fs.writeFile(path.join(work, `studio-auto-dj-countdown-${mode}.png`), (await captureStudioPage()).toPNG());
  }
  win.setSize(1758, 920); await evaluate("qa.setMode('dark'); qa.finishAutoDj()");
  await waitForShow(state => state.phase === 'intro', 'AutoDJ-Titelende startet ohne zweiten Klick das Intro');
  assert.equal(await evaluate("qa.handshakeStarts"), 1);
  assert.equal(await evaluate("document.querySelector('#broadcast-start-notice').hidden"), true);
  assert.deepEqual((await snapshot()).playOrder, []);
  await evaluate("qa.endJingle()");
  await waitFor(state => state.active && state.playOrder.length === 1, 'nach dem vollständigen Intro beginnt Mixpilot');
  await evaluate("qa.handover.stopForSignOut()");
  await evaluate("(async () => { await qa.seed(2, false); await qa.prepareShow('intro', 'outro'); document.querySelector('#broadcast-button').click(); })()");
  await waitForShow(state => /Sendestart abbrechen/.test(state.label), 'zweiter AutoDJ-Start wartet');
  await evaluate("document.querySelector('#broadcast-button').click()");
  await waitForShow(state => state.state === 'offline', 'Abbruch bleibt offline');
  await evaluate("qa.finishAutoDj(); qa.waitForAutoDj=false"); await delay(30);
  assert.equal(await evaluate("qa.handshakeStarts"), 1, 'nach dem Abbruch startet keine verspätete Verbindung');
  assert.equal(await evaluate("document.querySelector('#broadcast-start-notice').hidden"), true);
  await evaluate("(async () => { qa.waitForAutoDj=true; qa.failAutoDj=true; await qa.prepareShow('intro', 'outro'); document.querySelector('#broadcast-button').click(); })()");
  await waitForShow(state => /Sendestart abbrechen/.test(state.label), 'Statusfehler wird während des Wartens simuliert');
  await evaluate("qa.finishAutoDj()");
  await waitForShow(state => state.state === 'error', 'fehlende Restlaufzeit stoppt den Start');
  assert.equal(await evaluate("document.querySelector('#broadcast-start-notice').hidden"), false);
  assert.match(await evaluate("document.querySelector('#broadcast-start-track').textContent"), /AutoDJ-Restlaufzeit/);
  assert.equal(await evaluate("qa.handshakeStarts"), 1);
  await evaluate("qa.waitForAutoDj=false; qa.failAutoDj=false; qa.emitBroadcast('offline')");
}

// Den tatsächlichen Ablauf mit zurückgehaltener Jingle-Endmeldung prüfen.
async function checkIntroAndOutro(ctx) {
  const { win, evaluate, snapshot, waitFor, waitForShow, delay, work, captureStudioPage } = ctx;
  await evaluate(`(async () => {
    await qa.seed(2, false); qa.manualJingleEnd = true;
    qa.seedJingles();
    qa.handshakeStarts = 0;
    await qa.prepareShow('intro', 'outro');
  })()`);
  assert.match((await evaluate("qa.showSnapshot()")).label, /Sendung starten/);
  assert.equal(await evaluate("qa.handshakeStarts"), 0, "die Vorbereitung selbst öffnet keine Verbindung");
  await evaluate("document.querySelector('#broadcast-button').click()");
  await waitFor(state => state.playOrder.length === 0 && !state.active && state.decks.A.trackId, "Musik ist für das Intro vorbereitet");
  await waitForShow(state => state.phase === 'intro', 'Intro beginnt nach Vorbereitung');
  assert.equal((await evaluate("qa.showSnapshot()")).phase, 'intro');
  assert.equal(await evaluate("qa.currentMetadata()"),'Testmoderator - Live bei Radio MischWerk',"beim Intro werden DJ und neutrale Titelanzeige ohne Dateiname übertragen");
  assert.equal((await evaluate("qa.showSnapshot()")).held, true);
  assert.equal(await evaluate("qa.commands.findIndex(c => c.action === 'jingle-prepare') < qa.commands.findIndex(c => c.action === 'jingle-play')"), true);
  await evaluate("qa.refill('track-4'); qa.start(); document.querySelector('#deck-a-play').click(); qa.tryManualJingle()");
  assert.deepEqual((await snapshot()).playOrder, [], "während des Intros kann kein zweiter Musikstart dazwischenkommen");
  await fs.writeFile(path.join(work, 'studio-show-intro.png'), (await captureStudioPage()).toPNG());
  await evaluate("qa.endJingle()");
  await waitFor(state => state.active && state.playOrder.length === 1 && !state.preparing, "Musik beginnt erst nach vollständigem Intro");
  await evaluate("qa.emitBroadcast('live'); qa.emitBroadcast('reconnecting'); qa.emitBroadcast('live')");
  assert.equal(await evaluate("qa.commands.filter(c => c.action === 'jingle-play' && c.trackId === 'intro').length"), 1);
  await evaluate("document.querySelector('#show-edit').click()");
  await waitForShow(state => state.dialog, 'Outro-Auswahl geöffnet');
  assert.equal(await evaluate("document.querySelector('#show-intro-field').hidden"), true);
  await evaluate("document.querySelector('#show-outro').value = 'anderes-outro'; qa.answerStart('start')");
  await waitForShow(state => !state.editing && state.selection.outroTrackId === 'anderes-outro', 'Outro-Auswahl vollständig übernommen');
  assert.equal((await evaluate("qa.showSnapshot()")).selection.outroTrackId, 'anderes-outro');
  assert.equal((await evaluate("qa.showSnapshot()")).phase, 'music', "Outro ändern löst noch kein Ende aus");
  await evaluate("qa.endRequestIndex = qa.commands.length; document.querySelector('#broadcast-button').click()");
  await waitForShow(state => state.phase === 'ending', 'Der aktuelle Titel wird vor dem Outro ausgespielt');
  await delay(80);
  assert.equal((await evaluate("qa.showSnapshot()")).phase, 'ending');
  assert.equal(await evaluate("qa.commands.slice(qa.endRequestIndex).some(c => c.action === 'pause' || c.action === 'music-fade' && c.value === 0 || c.action === 'jingle-play')"), false,
    'Sendung beenden darf den laufenden Titel weder abschneiden noch das Outro vorziehen');
  assert.equal((await snapshot()).native.A.playing || (await snapshot()).native.B.playing, true);
  await evaluate("qa.refill('track-5'); qa.start(); document.querySelector('#deck-b-play').click()");
  assert.deepEqual((await snapshot()).playOrder, ['track-1'], 'Während des Ausspielens startet kein Folgetitel.');
  await evaluate('qa.end()');
  await waitForShow(state => state.phase === 'outro', 'Outro beginnt erst nach dem echten Titelende');
  assert.equal((await evaluate("qa.showSnapshot()")).phase, 'outro');
  assert.equal(await evaluate("qa.currentMetadata()"),'Testmoderator - Live bei Radio MischWerk',"der Outro-Dateiname bleibt verborgen");
  assert.equal((await evaluate("qa.showSnapshot()")).jingle, 'anderes-outro');
  assert.equal((await evaluate("qa.showSnapshot()")).state, 'live', "Verbindung bleibt bis zum Jingle-Ende bestehen");
  assert.equal((await snapshot()).native.A.playing || (await snapshot()).native.B.playing, false);
  assert.deepEqual((await snapshot()).playOrder, ['track-1'], "beim Abschluss startet kein weiterer Musiktitel");
  await fs.writeFile(path.join(work, 'studio-show-outro.png'), (await captureStudioPage()).toPNG());
  win.setSize(1454,760);
  await delay(80);
  assert.equal(await evaluate("document.querySelector('#broadcast-button').getBoundingClientRect().right <= innerWidth"), true);
  assert.equal(await evaluate("document.querySelector('#broadcast-button').getBoundingClientRect().bottom <= innerHeight"), true, "sofortiges Beenden bleibt auch im kleinsten Fenster erreichbar");
  await fs.writeFile(path.join(work, 'studio-show-outro-small.png'), (await captureStudioPage()).toPNG());
  win.setSize(1758,920);
  await evaluate("qa.endJingle()");
  await waitForShow(state => state.state === 'offline', 'Verbindung nach Outro vollständig beendet');
  assert.equal((await evaluate("qa.showSnapshot()")).state, 'offline');
  assert.deepEqual(await evaluate("qa.lastStopOptions"), {drain:true}, "das Ende wartet auf die letzten Encoderframes");
  assert.match((await evaluate("qa.showSnapshot()")).label, /Sendung vorbereiten/);
  await evaluate("qa.openPreparation()");
  assert.equal(await evaluate("document.querySelector('#show-outro').value"), 'anderes-outro', "letzte Auswahl bleibt ein Vorschlag");
  await evaluate("qa.answerStart('cancel')");
  await delay(20);
  // Fehlende Datei verhindert den Start vor der Anmeldung; die Auswahl bleibt änderbar.
  await evaluate("qa.prepareShow('intro', '')");
  await evaluate("qa.missingJingle = 'intro'; qa.handshakeStarts = 0; document.querySelector('#broadcast-button').click()");
  await delay(60);
  assert.equal(await evaluate("qa.handshakeStarts"), 0);
  assert.equal((await evaluate("qa.showSnapshot()")).held, false);
  await evaluate("qa.missingJingle = ''; qa.emitBroadcast('offline')");
  await evaluate("qa.prepareShow('intro', '')");
  await evaluate("document.querySelector('#broadcast-button').click()");
  await delay(50);
  assert.equal((await evaluate("qa.showSnapshot()")).phase, 'intro');
  await evaluate("document.querySelector('#broadcast-button').click()");
  await delay(70);
  await evaluate("qa.endJingle()");
  assert.equal((await evaluate("qa.showSnapshot()")).phase, 'idle');
  assert.equal((await evaluate("qa.showSnapshot()")).state, 'offline');
  assert.equal((await evaluate("qa.showSnapshot()")).held, false);
  await evaluate("qa.manualJingleEnd = false; qa.showSelection = {introTrackId:null,outroTrackId:null}");
  await evaluate("(async () => { await qa.seed(1,false); await qa.prepareShow('', 'outro'); document.querySelector('#broadcast-button').click(); })()");
  await waitFor(state=>state.active && state.playOrder.length===1,"Start nur mit Outro beginnt direkt mit Musik");
  await evaluate("qa.missingJingle = 'outro'; document.querySelector('#broadcast-button').click()");
  await waitForShow(state=>state.phase==='music' && !state.held, 'fehlendes Outro gibt die laufende Musik wieder frei');
  assert.equal((await evaluate("qa.showSnapshot()")).state,'live');
  assert.equal((await evaluate("qa.showSnapshot()")).held,false);
  assert.equal((await snapshot()).native[(await snapshot()).activeDeckName].playing,true,"fehlendes Outro lässt die laufende Musik weiterlaufen");
  await evaluate("qa.missingJingle = ''; document.querySelector('#show-edit').click()");
  await waitForShow(state=>state.dialog && state.editing, 'Outro-Auswahl ist zum Bearbeiten geöffnet');
  await evaluate("document.querySelector('#show-outro').value = ''; qa.answerStart('start')");
  await waitForShow(state=>!state.dialog && !state.editing && state.selection.outroTrackId===null, 'Abwahl des Outros ist gespeichert');
  const jingleStarts = await evaluate("qa.commands.filter(c=>c.action==='jingle-play').length");
  await evaluate("document.querySelector('#broadcast-button').click()");
  await waitForShow(state=>state.state==='offline' && state.phase==='idle', 'Sendung ohne Outro ist vollständig beendet');
  assert.equal((await evaluate("qa.showSnapshot()")).state,'offline');
  assert.equal(await evaluate("qa.commands.filter(c=>c.action==='jingle-play').length"),jingleStarts,"abgewähltes Outro wird beim Ende nicht gespielt");
  await evaluate("(async () => { await qa.seed(1,false); await qa.prepareShow(); qa.clearQueue(); document.querySelector('#broadcast-button').click(); })()");
  await delay(30);
  assert.equal((await evaluate("qa.startDialog()")).open,true,"nachträglich geleerte Warteschlange muss erneut bestätigt werden");
  await evaluate("qa.answerStart('cancel'); qa.emitBroadcast('offline')");
  await delay(30);
}

module.exports = { checkAutoDjCountdown, checkIntroAndOutro };
