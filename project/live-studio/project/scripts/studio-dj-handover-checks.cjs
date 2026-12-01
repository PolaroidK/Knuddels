"use strict";
// DJ-Übergabe: Dialog bei langsamer Cloud, Kontowechsel und wiederholte Übernahme.
// Läuft im Hauptprozess der isolierten Studio-Simulation; ctx stammt aus studio-preview-session.cjs.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");

// Sofortiger, abbrechbarer DJ-Dialog bei langsamer Cloud und Bahnschrift.
async function checkHandoverDialog(ctx) {
  const { win, evaluate, snapshot, waitFor, waitForShow, delay, work, captureStudioPage } = ctx;
  console.log('Prüfe sofortigen, abbrechbaren DJ-Dialog bei langsamer Cloud und Bahnschrift.');
  await evaluate("qa.emitBroadcast('live'); qa.deferDjList=true; qa.djListCalls=0; qa.djHandover.setIdentity('dialog-dj'); document.querySelector('#dj-handover-button').click()");
  assert.equal(await evaluate("document.querySelector('#dj-handover-dialog').open"),true,'Dialog öffnet vor der Cloudantwort');
  assert.equal(await evaluate("document.querySelector('#dj-handover-recipient').disabled && document.querySelector('#dj-handover-offer').disabled"),true);
  assert.equal(await evaluate("qa.djListCalls"),1);
  await evaluate("document.querySelector('#dj-handover-cancel').click(); qa.deferDjList=false; qa.releaseDjList()");
  await delay(30);
  assert.equal(await evaluate("document.querySelector('#dj-handover-dialog').open"),false,'späte Antwort öffnet keinen abgebrochenen Dialog');
  await evaluate("document.querySelector('#dj-handover-button').click()");
  await delay(20);
  assert.equal(await evaluate("qa.djListCalls"),1,'erneutes Öffnen nutzt kurzzeitig die bereits geladene Liste');
  assert.deepEqual(await evaluate("[...document.querySelector('#dj-handover-recipient').options].map(o=>o.value)"),['','next-dj']);
  await evaluate("document.querySelector('#dj-handover-recipient').value='next-dj'; document.querySelector('#dj-handover-recipient').dispatchEvent(new Event('change')); qa.deferDjList=true; document.querySelector('#dj-handover-retry').click()");
  assert.equal(await evaluate("document.querySelector('#dj-handover-recipient').value"),'next-dj','Aktualisierung erhält die sofort sichtbare Auswahl');
  assert.equal(await evaluate("document.querySelector('#dj-handover-recipient').disabled"),false,'eine langsame Aktualisierung sperrt vorhandene Konten nicht');
  await evaluate("qa.deferDjList=false;qa.releaseDjList()");
  await delay(20);
  for (const mode of ['dark','light']) {
    await evaluate(`qa.setMode('${mode}')`); win.setSize(1454,760); await delay(80);
    const layout = await evaluate(`(() => { const d=document.querySelector('#dj-handover-dialog'),r=d.getBoundingClientRect();
      return {width:r.width,scrolling:d.scrollWidth>d.clientWidth,inside:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,
        textSize:parseFloat(getComputedStyle(d.querySelector('p')).fontSize),buttonSize:parseFloat(getComputedStyle(d.querySelector('#dj-handover-offer')).fontSize),
        fonts:[...d.querySelectorAll('h2,p,select,button')].map(e=>getComputedStyle(e).fontFamily)}; })()`);
    assert.ok(layout.width<=462 && layout.inside && !layout.scrolling,'kompakter Dialog bleibt vollständig im kleinen Fenster');
    assert.ok(layout.textSize>=14 && layout.buttonSize>=14,'Texte bleiben lesbar: '+JSON.stringify(layout));
    assert.ok(layout.fonts.every(font=>font.includes('Bahnschrift')));
    await fs.writeFile(path.join(work,`studio-dj-handover-${mode}.png`),(await captureStudioPage()).toPNG());
    const dialogClip = await evaluate("(() => { const r=document.querySelector('#dj-handover-dialog').getBoundingClientRect();return {x:Math.floor(r.x),y:Math.floor(r.y),width:Math.ceil(r.width),height:Math.ceil(r.height)}; })()");
    await fs.writeFile(path.join(work,`studio-dj-handover-dialog-${mode}.png`),(await captureStudioPage(dialogClip)).toPNG());
  }
  win.webContents.debugger.attach('1.3');
  try {
    await win.webContents.debugger.sendCommand('DOM.enable'); await win.webContents.debugger.sendCommand('CSS.enable');
    const {root:doc} = await win.webContents.debugger.sendCommand('DOM.getDocument');
    const {nodeId} = await win.webContents.debugger.sendCommand('DOM.querySelector',{nodeId:doc.nodeId,selector:'#dj-handover-title'});
    const {fonts} = await win.webContents.debugger.sendCommand('CSS.getPlatformFontsForNode',{nodeId});
    const hasBahnschrift = await fs.access('C:/Windows/Fonts/bahnschrift.ttf').then(()=>true,()=>false);
    if (hasBahnschrift) assert.ok(fonts.some(font=>font.familyName==='Bahnschrift'&&font.glyphCount>0),'Bahnschrift wird tatsächlich gerendert');
    console.log('Tatsächlich verwendete Dialogschrift:',fonts.map(font=>font.familyName).join(', '));
  } finally { win.webContents.debugger.detach(); }
  await evaluate("qa.failDjList=true; document.querySelector('#dj-handover-retry').click()"); await delay(20);
  assert.match(await evaluate("document.querySelector('#dj-handover-dialog-status').textContent"),/nicht geladen/);
  assert.equal(await evaluate("document.querySelector('#dj-handover-offer').disabled"),false,'eine fehlgeschlagene Aktualisierung erhält die Auswahl; beim Anbieten prüft der Server erneut');
  await evaluate("qa.failDjList=false; document.querySelector('#dj-handover-retry').click()"); await delay(20);
  await evaluate("const select=document.querySelector('#dj-handover-recipient');select.value='next-dj';select.dispatchEvent(new Event('change'))");
  assert.equal(await evaluate("document.querySelector('#dj-handover-offer').disabled"),false);
  await evaluate("document.querySelector('#dj-handover-cancel').click(); qa.djHandover.stop(); qa.deferDjList=true; qa.djHandover.setIdentity('dialog-dj'); document.querySelector('#dj-handover-button').click(); qa.oldDjResolver=qa.releaseDjList; qa.djAccounts=[{uid:'second-dialog-dj',username:'Eigenes Konto'},{uid:'fresh-dj',username:'DJ Morgenlicht'}]; qa.deferDjList=false; qa.djHandover.setIdentity('second-dialog-dj'); qa.oldDjResolver()");
  await delay(30);
  assert.equal(await evaluate("document.querySelector('#dj-handover-dialog').open"),false,'Kontowechsel verwirft alten offenen Abruf');
  await evaluate("qa.djAccounts=[{uid:'second-dialog-dj',username:'Eigenes Konto'},{uid:'fresh-dj',username:'DJ Morgenlicht'}]; document.querySelector('#dj-handover-button').click()"); await delay(20);
  assert.deepEqual(await evaluate("[...document.querySelector('#dj-handover-recipient').options].map(o=>o.value)"),['','fresh-dj'],'voriges Konto liefert keine zwischengespeicherte Liste');
  await evaluate("document.querySelector('#dj-handover-cancel').click(); qa.djHandover.setIdentity('studio-test-dj'); qa.setMode('dark'); qa.emitBroadcast('offline')");
  win.setSize(1758,920);
}

// Dieselbe Sendesteuerung muss nach einer abgegebenen Sendung wieder übernehmen können.
async function checkRepeatedHandover(ctx) {
  const { win, evaluate, snapshot, waitFor, waitForShow, delay, work, captureStudioPage } = ctx;
  console.log('Prüfe wiederholte DJ-Übernahme mit der tatsächlichen Sendesteuerung.');
  await evaluate("(async () => { await qa.seed(2,false); await qa.playManually(); qa.emitBroadcast('live'); await qa.handover.finishOutgoingHandover(); await qa.handover.prepareIncomingHandover(); await qa.handover.connectIncomingHandover(); })()");
  assert.equal(await evaluate("qa.lastBroadcastOptions.handover"),true,'Übernahme verbindet mit stummem Sendeweg');
  assert.equal((await evaluate("qa.showSnapshot()")).phase,'handover-wait');
  assert.equal((await snapshot()).native.A.playing || (await snapshot()).native.B.playing,false,'vor der Freigabe startet keine Musik');
  console.log('Stumme Übernahme bereit; prüfe Intro und Mixpilot.');
  await evaluate("qa.handover.startIncomingHandoverIntro()");
  await waitFor(state=>state.active && state.playOrder.length===2,'Mixpilot übernimmt nach freigegebener Übergabe');
  await evaluate("document.querySelector('#broadcast-button').click()");
  await waitForShow(state=>state.state==='offline','übernommene Sendung kann normal beendet werden');
  console.log('Prüfe Abbruch während des Ladens der Sendevorbereitung.');
  await evaluate("qa.deferShowLoad=true; qa.prepareAccepted=false; qa.prepareError=''; qa.preparingHandover=qa.handover.prepareIncomingHandover().then(()=>{qa.prepareAccepted=true;},error=>{qa.prepareError=error.message;}); true");
  for(let i=0;i<100 && !await evaluate("Boolean(qa.releaseShowLoad)");i++) await delay(10);
  assert.equal(await evaluate("Boolean(qa.releaseShowLoad)"),true);
  await evaluate("(async()=>{await qa.handover.abortIncomingHandover();qa.deferShowLoad=false;qa.releaseShowLoad();await qa.preparingHandover;})()");
  assert.equal(await evaluate("qa.prepareAccepted"),false,'abgebrochene Vorbereitung wird nicht verspätet angenommen');
  assert.match(await evaluate("qa.prepareError"),/abgebrochen/);
  await evaluate("(async()=>{await qa.handover.prepareIncomingHandover();await qa.handover.abortIncomingHandover();})()");
  console.log('DJ-Übernahme und Abbruch geprüft.');
}

module.exports = { checkHandoverDialog, checkRepeatedHandover };
