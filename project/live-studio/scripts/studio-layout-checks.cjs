"use strict";
// Gesamtlayout: interaktive Führung, Panelaufteilung und Pixeldichten.
// Läuft im Hauptprozess der isolierten Studio-Simulation; ctx stammt aus studio-preview-session.cjs.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");

// 23 Führungsschritte, Escape, Panelgeometrie und Verbreiterung.
async function checkGuidedTourAndPanels(ctx) {
  const { win, evaluate, snapshot, waitFor, waitForShow, delay, work, captureStudioPage } = ctx;
  for (const [width,height,mode] of [[1758,920,'dark'],[1758,920,'light'],[1454,760,'dark'],[1454,760,'light']]) {
    win.setSize(width,height); await evaluate(`qa.setMode('${mode}')`); await delay(60);
    await evaluate("document.querySelector('#help-open').click();document.querySelector('#guided-tour-start').click()");
    for (let step=1;step<=23;step++) {
      await delay(25);
      const tour=await evaluate("(() => {const card=document.querySelector('#guided-tour-card').getBoundingClientRect();const frame=document.querySelector('#guided-tour-frame').getBoundingClientRect();return {open:document.querySelector('#guided-tour-dialog').open,progress:document.querySelector('#guided-tour-progress').textContent,cardFits:card.left>=0&&card.top>=0&&card.right<=innerWidth&&card.bottom<=innerHeight,highlightVisible:frame.width>0&&frame.height>0}})()");
      assert.equal(tour.open,true); assert.equal(tour.progress,`Schritt ${step} von 23`);
      assert.equal(tour.cardFits,true,'jeder Hilfeschritt bleibt sichtbar'); assert.equal(tour.highlightVisible,true);
      if (step === 23) {
        // HTML-Dialoge melden close asynchron; die Fokusprüfung folgt diesem Ereignis.
        await evaluate("new Promise((resolve,reject)=>{const dialog=document.querySelector('#guided-tour-dialog');const timer=setTimeout(()=>reject(new Error('Hilfeführung meldet kein Schließereignis')),2000);dialog.addEventListener('close',()=>{clearTimeout(timer);resolve();},{once:true});document.querySelector('#guided-tour-next').click();})");
      } else await evaluate("document.querySelector('#guided-tour-next').click()");
    }
    assert.equal(await evaluate("document.querySelector('#guided-tour-dialog').open"),false);
    await evaluate("document.querySelector('#help-open').click();document.querySelector('#guided-tour-start').click()");
    await delay(25);
    assert.equal(await evaluate("document.querySelector('#guided-tour-progress').textContent"),'Schritt 1 von 23');
    win.webContents.sendInputEvent({type:'keyDown',keyCode:'Escape'});
    win.webContents.sendInputEvent({type:'keyUp',keyCode:'Escape'});
    const escapeDeadline = Date.now() + 2000;
    while (await evaluate("document.querySelector('#guided-tour-dialog').open || document.activeElement.id!=='help-open'")) {
      if (Date.now() >= escapeDeadline) break;
      await delay(20);
    }
    assert.equal(await evaluate("document.querySelector('#guided-tour-dialog').open"),false,'Escape beendet die Führung');
    assert.equal(await evaluate("document.activeElement.id"),'help-open');
    const geometry=await evaluate("qa.panelGeometry()");
    assert.ok(geometry[2].left>=geometry[1].right+13,'Wünsche stehen rechts neben der Warteschlange');
    assert.ok(Math.abs(geometry[0].height-geometry[2].height)<1);
    assert.ok(geometry[2].bottom<=height && geometry[2].right<=width);
    assert.ok(Math.abs(geometry[0].width-geometry[1].width)<1,'vorhandene Spalten behalten ihre gleich breite Aufteilung');
    assert.equal(await evaluate("document.querySelectorAll('.topbar .brand-mark').length"),1,'ein kleines Markenlogo im Header');
    assert.equal(await evaluate("Boolean(document.querySelector('.station-artwork'))"),false,'kein großes rechtes Logo');
    const boxGeometry=await evaluate("(() => {const box=document.querySelector('.wishbox-control').getBoundingClientRect(),button=document.querySelector('#public-wishbox-toggle').getBoundingClientRect();return {left:box.left,right:box.right,bottom:box.bottom,buttonInside:button.left>=box.left&&button.right<=box.right,pointer:getComputedStyle(document.querySelector('#public-wishbox-toggle')).pointerEvents,accessible:!document.querySelector('#public-wishbox-toggle').closest('[aria-hidden=\"true\"]')}})()");
    assert.ok(boxGeometry.left>=geometry[2].left&&boxGeometry.right<=geometry[2].right&&boxGeometry.bottom<geometry[2].bottom,'Schalter bleibt innerhalb der gemeinsamen Musikwünsche-Card');
    assert.equal(await evaluate("document.querySelector('.wishes-panel').contains(document.querySelector('.wishbox-control'))"),true,'Wunschbox und Musikwünsche besitzen dieselbe Card');
    assert.equal(await evaluate("getComputedStyle(document.querySelector('.wishbox-control')).borderBottomStyle"),'solid','eine Trennlinie gliedert die gemeinsame Card');
    assert.equal(boxGeometry.buttonInside,true);assert.equal(boxGeometry.pointer,'auto');assert.equal(boxGeometry.accessible,true);
    await fs.writeFile(path.join(work,`studio-wishes-${mode}-${width}.png`),(await captureStudioPage()).toPNG());
    // Größere Fenster verteilen ihren zusätzlichen Raum auf die Arbeitsbereiche.
    win.setSize(width+200,height); await delay(60);
    const enlarged=await evaluate("qa.panelGeometry()");
    for(let i=0;i<2;i++) {
      assert.ok(enlarged[i].width>geometry[i].width+75,'Bibliothek und Warteschlange nutzen die zusätzliche Breite');
      assert.ok(Math.abs(enlarged[i].height-geometry[i].height)<1,'die vertikale Aufteilung bleibt beim Verbreitern stabil');
    }
    win.setSize(width,height); await delay(60);
  }
}

// Darstellung bei 125 und 150 Prozent Pixeldichte.
async function checkRenderDensity(ctx) {
  const { win, evaluate, snapshot, waitFor, waitForShow, delay, work, captureStudioPage } = ctx;
  win.setSize(1758,920);
  await evaluate("qa.setMode('dark')");
  win.webContents.debugger.attach('1.3');
  try {
    for (const scale of [1.25,1.5]) {
      await win.webContents.debugger.sendCommand('Emulation.setDeviceMetricsOverride',{width:1454,height:760,deviceScaleFactor:scale,mobile:false});
      await delay(70);
      const scaled=await evaluate("({scale:devicePixelRatio,width:innerWidth,height:innerHeight,panels:qa.panelGeometry()})");
      assert.equal(scaled.scale,scale);
      assert.ok(scaled.panels.every(panel=>panel.right<=scaled.width&&panel.bottom<=scaled.height));
      const shot=await win.webContents.debugger.sendCommand('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
      const png=Buffer.from(shot.data,'base64');
      assert.ok(Math.abs(png.readUInt32BE(16)-1454*scale)<=1,'die Aufnahme verwendet die emulierte Pixeldichte');
      await fs.writeFile(path.join(work,`studio-wishes-scale-${scale}.png`),png);
    }
  } finally {
    await win.webContents.debugger.sendCommand('Emulation.clearDeviceMetricsOverride');
    win.webContents.debugger.detach();
  }
  await delay(80);
  await fs.writeFile(path.join(work,'studio-wishes.png'),(await captureStudioPage()).toPNG());
}

module.exports = { checkGuidedTourAndPanels, checkRenderDensity };
