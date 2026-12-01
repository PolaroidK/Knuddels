"use strict";
// Sendethema und Wunschbox-Schalter vor und während der Sendung.
// Läuft im Hauptprozess der isolierten Studio-Simulation; ctx stammt aus studio-preview-session.cjs.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");

// Gespeicherte Auswahl, Entwurf, Layout und bestätigte Wunschboxänderungen.
async function checkTopicAndWishbox(ctx) {
  const { win, evaluate, snapshot, waitFor, waitForShow, delay, work, captureStudioPage } = ctx;
  await evaluate("(async()=>{await qa.seed(2,false);qa.emitBroadcast('offline');qa.savedTopicServer=await window.mischwerk.getServerSettings();qa.serverState={activeServerId:'default',profiles:[{id:'default',isBuiltIn:true,host:'127.0.0.1',port:8000,mountpoint:'/dj01',username:'synthetic',hasPassword:true}]};qa.showSelection={introTrackId:null,outroTrackId:null,topic:'Gespeicherter Vorschlag'};await qa.handover.refreshAvailability();await qa.handover.refreshPreparation();})()");
  assert.match(await evaluate("document.querySelector('#public-broadcast-topic').textContent"),/^Gespeicherter Vorschlag$/);
  assert.equal(await evaluate("document.querySelector('#public-wishbox-toggle').disabled"),false,'der vorhandene Schalter ist vor der Sendung bedienbar');
  await evaluate("qa.wishboxCalls=[];qa.deferShowSave=true;document.querySelector('#public-wishbox-toggle').click()");
  assert.equal(await evaluate("document.querySelector('#broadcast-button').disabled"),true,'Sendestart wartet auf die gespeicherte Auswahl');
  await evaluate("qa.releaseShowSave();qa.deferShowSave=false");await delay(20);
  assert.equal(await evaluate("qa.showSelection.wishboxOpen"),false);
  assert.equal(await evaluate("document.querySelector('#public-wishbox-state').textContent"),'Ohne Wunschbox');
  assert.equal(await evaluate("qa.wishboxCalls.length"),0,'vorherige Auswahl erzeugt keine öffentliche Freigabe');
  await evaluate("qa.handover.refreshPreparation()");
  assert.equal(await evaluate("document.querySelector('#public-wishbox-state').textContent"),'Ohne Wunschbox','erneutes Einlesen erhält die gespeicherte Auswahl');
  await evaluate("qa.failShowSave=true;document.querySelector('#public-wishbox-toggle').click()");await delay(20);
  assert.equal(await evaluate("document.querySelector('#public-wishbox-state').textContent"),'Ohne Wunschbox','ein Speicherfehler ändert die Auswahl nicht');
  await evaluate("qa.failShowSave=false;document.querySelector('#public-wishbox-toggle').click()");await delay(20);
  assert.equal(await evaluate("document.querySelector('#public-wishbox-state').textContent"),'Mit Wunschbox');
  assert.equal(await evaluate("document.querySelector('#public-wishbox-state').hidden"),true,'die Schalterstellung genügt als sichtbare Zustandsanzeige');
  assert.equal(await evaluate("document.querySelector('#public-wishbox-note').classList.contains('visually-hidden')"),true,'keine zusätzliche sichtbare Erklärung unter dem Schalter');
  await evaluate("qa.setBroadcastState('connecting')");
  assert.equal(await evaluate("document.querySelector('#public-wishbox-toggle').classList.contains('is-on')"),true,'der Verbindungsaufbau lässt die vorbereitete Schalterstellung ruhig stehen');
  await evaluate("qa.setBroadcastState('offline')");
  assert.equal(await evaluate("document.querySelector('#public-wishbox-toggle').classList.contains('crossfade-toggle')"),true);
  await evaluate("document.querySelector('#topic-edit').click();document.querySelector('#show-topic').value='Nur ein offener Entwurf'");
  assert.match(await evaluate("document.querySelector('#public-broadcast-topic').textContent"),/Gespeicherter Vorschlag/);
  await evaluate("document.querySelector('#topic-editor [value=cancel]').click()");
  await waitForShow(state=>!state.dialog&&!state.editing,'Abbruch der Themenbearbeitung vollständig geschlossen');
  assert.equal(await evaluate("qa.showSelection.topic"),'Gespeicherter Vorschlag','Abbrechen speichert keinen Entwurf');
  await evaluate("document.querySelector('#topic-edit').click();document.querySelector('#show-topic').value='Dies und Das';document.querySelector('#topic-editor [value=save]').click()");
  await waitForShow(state=>!state.dialog&&!state.editing,'Vorbereitungsthema übernommen');
  assert.equal(await evaluate("qa.showSelection.topic"),'Dies und Das');
  await evaluate("qa.openPreparation()");await evaluate("qa.answerStart('start')");await waitForShow(state=>!state.dialog&&!state.editing,'Intro und Outro unabhängig vom Thema vorbereiten');
  assert.match(await evaluate("document.querySelector('#public-broadcast-topic').textContent"),/^Dies und Das$/);
  assert.equal(await evaluate("document.querySelector('#public-broadcast-status').hidden"),true,'kein doppelter Offline-Status');
  assert.equal(await evaluate("document.querySelector('#station-state-label').textContent"),'OFFLINE');
  for(const [width,height,mode] of [[1758,920,'dark'],[1758,920,'light'],[1454,760,'dark'],[1454,760,'light'],[1920,1080,'dark'],[2560,1440,'light']]) {
    win.setSize(width,height); await evaluate(`qa.setMode('${mode}')`); await delay(80);
    const layout=await evaluate(`(()=>{
      const panel=document.querySelector('#public-broadcast'),topic=document.querySelector('#public-broadcast-topic'),card=document.querySelector('.wishes-panel');
      const p=panel.getBoundingClientRect(),t=topic.getBoundingClientRect(),c=card.getBoundingClientRect(),box=document.querySelector('.deck-grid').getBoundingClientRect();
      const size=id=>getComputedStyle(document.querySelector(id)).fontSize;
      return {heading:document.querySelector('#public-broadcast-topic-heading').textContent,onDeckLevel:Math.abs(p.top-box.top)<1,aboveWishbox:p.bottom<=c.top-12,
        aligned:Math.abs((p.left+p.right-c.left-c.right)/2)<1,topicBelowHeading:t.top>=document.querySelector('#public-broadcast-topic-heading').getBoundingClientRect().bottom,
        inHeader:document.querySelector('.main-area').contains(panel),noLooseLine:!document.querySelector('.bottom-strip #public-broadcast'),
        sizes:[size('#public-broadcast-topic-heading'),size('#public-wishbox-heading'),size('#wishes-heading')],duplicateStatus:!document.querySelector('#public-broadcast-status').hidden};})()`);
    assert.equal(layout.heading,'Sendethema');assert.equal(layout.onDeckLevel,true);assert.equal(layout.aboveWishbox,true);assert.equal(layout.aligned,true);
    assert.equal(layout.topicBelowHeading,true);assert.equal(layout.inHeader,true);assert.equal(layout.noLooseLine,true);assert.equal(layout.duplicateStatus,false);
    assert.equal(layout.sizes[0],layout.sizes[2]);assert.equal(layout.sizes[1],layout.sizes[2]);
    await evaluate(`qa.publicBroadcast({enabled:true,confirmed:true,topic:'${'W'.repeat(80)}',wishboxOpen:true,validForMs:45000})`);
    const long=await evaluate("(()=>{const p=document.querySelector('#public-broadcast').getBoundingClientRect(),c=document.querySelector('.wishes-panel').getBoundingClientRect();return {fits:p.bottom<=c.top-12,full:document.querySelector('#public-broadcast-topic').textContent.length,tooltip:document.querySelector('#public-broadcast-topic').title}})()");
    assert.equal(long.fits,true,'auch ein breites 80-Zeichen-Thema überlagert die Wunschbox nicht');assert.equal(long.full,80);assert.ok(long.tooltip.endsWith('W'.repeat(80)));
    await evaluate(`qa.publicBroadcast({enabled:true,confirmed:true,topic:'${'界'.repeat(80)}',wishboxOpen:true,validForMs:45000})`);
    assert.equal(await evaluate("(()=>{const p=document.querySelector('#public-broadcast').getBoundingClientRect(),c=document.querySelector('.wishes-panel').getBoundingClientRect();return p.bottom<=c.top-12})()"),true,'auch volle Unicodezeichen behalten Abstand zur Wunschbox');
    await evaluate(`qa.publicBroadcast({enabled:true,confirmed:true,topic:'${'W'.repeat(80)}',wishboxOpen:true,validForMs:45000})`);
    assert.equal(await evaluate("document.querySelector('.station-artwork-title')===null"),true,'kein zusätzlicher Schriftzug unter dem Logo');
    assert.equal(await evaluate("(()=>{const p=document.querySelector('#public-broadcast-topic');return getComputedStyle(p).overflowY==='auto'&&p.textContent.length===80})()"),true,'das vollständige lange Thema bleibt im eigenen Scrollbereich zugänglich');
    const geometry = () => evaluate("['.wishes-panel','.wishbox-control','#wishes-heading','#wishes-list','#missing-wishes-list'].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.x,r.y,r.width,r.height]})");
    const stable = await geometry();
    await evaluate("qa.setBroadcastState('live')");
    for (const pending of [true,false,true,false]) {
      await evaluate(`qa.publicBroadcast({enabled:true,confirmed:true,topic:'${'W'.repeat(80)}',wishboxOpen:true,pending:${pending},validForMs:45000})`);
      assert.deepEqual(await geometry(),stable,'Firebase-Lebenszeichen verschieben weder Wunschbox noch Listen');
      assert.equal(await evaluate("document.querySelector('#public-broadcast-notice').hidden"),true,'Routinebestätigungen bleiben unsichtbar');
      assert.equal(await evaluate("document.querySelector('#public-wishbox-toggle').disabled"),false,'Lebenszeichen lassen den Wunschboxschalter bedienbar');
    }
    await evaluate(`qa.publicBroadcast({enabled:true,confirmed:true,topic:'${'W'.repeat(80)}',wishboxOpen:true,message:'Die Bestätigung konnte nicht aktualisiert werden.',validForMs:45000})`);
    assert.deepEqual(await geometry(),stable,'auch echte Probleme verschieben die Listen nicht');
    await evaluate(`qa.publicBroadcast({enabled:true,confirmed:true,topic:'${'W'.repeat(80)}',wishboxOpen:true,validForMs:45000})`);
    win.webContents.invalidate(); await delay(100);
    await fs.writeFile(path.join(work,`studio-topic-layout-${mode}-${width}.png`),(await captureStudioPage()).toPNG());
    assert.equal(await evaluate("document.querySelector('#public-broadcast-status').hidden"),true,'kein zweiter On-Air-Status');
    await evaluate("qa.publicBroadcast({enabled:false,confirmed:false})");
    await evaluate("qa.setBroadcastState('offline')");
  }
  win.setSize(1758,920);await evaluate("qa.setMode('dark')");
  await evaluate("qa.publicState={enabled:true,confirmed:true,topic:'Öffentlich bestätigt',wishboxOpen:true,validForMs:45000};qa.publicBroadcast(qa.publicState);qa.wishboxCalls=[];qa.deferWishbox=true;document.querySelector('#public-wishbox-toggle').focus()");
  win.webContents.sendInputEvent({type:'keyDown',keyCode:'Space'});win.webContents.sendInputEvent({type:'keyUp',keyCode:'Space'});
  await delay(30);
  assert.deepEqual(await evaluate("qa.wishboxCalls"),[false],'Leertaste schaltet die bestätigte Wunschannahme aus');
  assert.equal(await evaluate("document.querySelector('#public-wishbox-toggle').classList.contains('is-on')"),true,'keine vorweggenommene Erfolgsschaltung');
  assert.equal(await evaluate("document.querySelector('#public-wishbox-toggle').disabled"),true);
  await evaluate("qa.releaseWishbox();qa.deferWishbox=false");await delay(20);
  assert.equal(await evaluate("document.querySelector('#public-wishbox-state').textContent"),'Geschlossen');
  assert.match(await evaluate("document.querySelector('#public-wishbox-note').textContent"),/offene Wünsche bleiben erhalten/);
  await evaluate("document.querySelector('#public-wishbox-toggle').click()");await delay(20);
  assert.equal(await evaluate("document.querySelector('#public-wishbox-state').textContent"),'Offen');
  await evaluate("qa.failWishbox=true;document.querySelector('#public-wishbox-toggle').click()");
  await waitFor(()=>evaluate("document.querySelector('#public-broadcast-status').textContent.includes('Die Änderung wurde nicht bestätigt')"),'fehlgeschlagene Wunschboxänderung bleibt sichtbar');
  assert.equal(await evaluate("document.querySelector('#public-wishbox-state').textContent"),'Offen','fehlende Bestätigung zeigt keinen falschen geschlossenen Zustand');
  await evaluate("qa.failWishbox=false;qa.publicBroadcast({enabled:false,confirmed:false,topic:''})");
  assert.match(await evaluate("document.querySelector('#public-broadcast-topic').textContent"),/^Dies und Das$/);
  win.webContents.invalidate(); await delay(150);
  await fs.writeFile(path.join(work,'studio-saved-preparation.png'),(await captureStudioPage()).toPNG());
  await evaluate("document.querySelector('#topic-edit').click()");
  await waitFor(()=>evaluate("!document.querySelector('#topic-editor').hidden"),'Gespeichertes Sendethema erneut öffnen');
  assert.equal(await evaluate("document.querySelector('#show-topic').value"),'Dies und Das');
  await evaluate("document.querySelector('#show-topic').value='Nicht speichern';document.querySelector('#topic-editor [value=cancel]').click()");
  // Das close-Ereignis wird asynchron zugestellt; erst danach nimmt die Steuerung einen neuen Start an.
  await waitForShow(state=>!state.dialog&&!state.editing,'Themenabbruch vor erneutem Sendestart vollständig abgeschlossen');
  assert.equal(await evaluate("qa.showSelection.topic"),'Dies und Das');
  assert.equal(await evaluate("document.querySelector('#broadcast-button').disabled"),false,'gespeicherte Vorbereitung bleibt startbar');
  await evaluate("qa.waitForAutoDj=true;qa.handshakeStarts=0;document.querySelector('#broadcast-button').click()");
  await waitForShow(state=>state.state==='connecting','Vorbereitung startet zunächst den abbrechbaren Countdown');
  await evaluate("document.querySelector('#broadcast-button').click()");
  await waitForShow(state=>state.state==='offline','Vorgemerkten Start abbrechen');
  await evaluate("qa.finishAutoDj?.()");await delay(20);
  assert.equal(await evaluate("qa.handshakeStarts"),0,'Abbruch öffnet keine spätere Verbindung');
  assert.match(await evaluate("document.querySelector('#public-broadcast-topic').textContent"),/Dies und Das/);
  await evaluate("(async()=>{qa.waitForAutoDj=false;qa.serverState=qa.savedTopicServer;qa.showSelection={introTrackId:null,outroTrackId:null,topic:''};await qa.handover.refreshAvailability();await qa.handover.refreshPreparation();})()");
}

module.exports = { checkTopicAndWishbox };
