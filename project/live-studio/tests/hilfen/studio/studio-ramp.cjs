"use strict";
// Ramp-Anzeige der Decks entlang der nativen Dateiposition.
// Läuft im Hauptprozess der isolierten Studio-Simulation; ctx stammt aus studio-preview-session.cjs.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
// Gemeinsame Ramp-Testvektoren (project/contracts/ im Repository-Stamm).
const { rampExamplesPath } = require("../../../scripts/studio-preview-session.cjs");

// Ramp gehört zur geladenen Aufnahme und folgt der tatsächlichen Dateiposition.
async function checkDeckRamp(ctx) {
  const { win, evaluate, snapshot, waitFor, waitForShow, delay, work, captureStudioPage } = ctx;
  const rampExamples = require(rampExamplesPath);
  await evaluate(`(async()=>{
    await qa.seed(0,false);
    qa.testTrackDurations={'track-1':180,'track-2':180};
    Object.assign(tracks.get('track-1'),{duration:180,ramp:${JSON.stringify(rampExamples[0].payload)}});
    Object.assign(tracks.get('track-2'),{duration:180,ramp:${JSON.stringify({...rampExamples[5].payload,rampMs:40000})}});
    await loadTrack('A','track-1',false,true);await loadTrack('B','track-2',false,true);
    qa.native.A.position=5;qa.native.B.position=7;qa.tick();
  })()`);
  const rampA=()=>evaluate("document.querySelector('#deck-a-ramp output').textContent");
  assert.equal(await rampA(),'≈ 0:13,4');
  assert.equal(await evaluate("document.querySelector('#deck-b-ramp output').textContent"),'0:33,0');
  await evaluate("qa.native.A.playing=true;qa.tick();document.querySelector('#deck-a-play').click()");await delay(30);
  const pausedRamp=await rampA();await delay(80);assert.equal(await rampA(),pausedRamp,'Pause startet keine unabhängige Ramp-Uhr');
  await evaluate("const seek=document.querySelector('#deck-a-seek');seek.value='100';seek.dispatchEvent(new Event('change'))");await delay(30);
  assert.equal(await rampA(),'≈ 0:00,4','Seek aktualisiert die bestätigte Dateistelle sofort');
  await evaluate("qa.native.A.position=20;qa.tick()");assert.equal(await rampA(),'0:00,0','Ramp wird nie negativ');
  await evaluate(`(async()=>{tracks.get('track-1').ramp=${JSON.stringify(rampExamples[3].payload)};await loadTrack('A','track-1',false,true);qa.tick()})()`);
  assert.equal(await rampA(),'Unsicher','unsichere Erkennung ist keine freie Sprechzeit');
  await evaluate(`(async()=>{tracks.get('track-1').ramp=${JSON.stringify(rampExamples[1].payload)};await loadTrack('A','track-1',false,true);qa.tick()})()`);
  assert.equal(await rampA(),'Ab Beginn','sofortiger Einsatz unterscheidet sich von unbekannt');
  await evaluate(`(async()=>{tracks.get('track-1').ramp=${JSON.stringify(rampExamples[0].payload)};await loadTrack('A','track-1',false,true);qa.native.A.position=5;qa.tick()})()`);
  await evaluate(`tracks.get('track-1').ramp=${JSON.stringify({...rampExamples[0].payload,revision:2,rampMs:25000})};qa.tick()`);
  assert.equal(await rampA(),'≈ 0:20,0','neue Revision derselben Aufnahme wird im Deck übernommen');
  await evaluate(`tracks.get('track-1').ramp=${JSON.stringify({...rampExamples[0].payload,revision:3,rampMs:25000,audioSha256:'f'.repeat(64)})};qa.tick()`);
  assert.equal(await rampA(),'—','eine geänderte Audiospur erhält keine fremde Marke');
  await evaluate(`tracks.get('track-1').ramp=${JSON.stringify({...rampExamples[0].payload,revision:4,rampMs:18400})};qa.native.A.position=5;qa.native.A.playing=true;qa.native.B.playing=true;qa.tick()`);
  for(const mode of ['dark','light']) {
    await evaluate(`qa.setMode('${mode}')`);win.webContents.invalidate();await delay(100);
    const fit=await evaluate("[...document.querySelectorAll('.deck-ramp')].every(node=>{const r=node.getBoundingClientRect();const p=node.parentElement.getBoundingClientRect();return r.left>=p.left&&r.right<=p.right&&r.height<=p.height})");
    assert.equal(fit,true,'beide Ramp-Anzeigen passen in den Deckkopf');
    await fs.writeFile(path.join(work,`studio-ramp-${mode}.png`),(await captureStudioPage()).toPNG());
  }
}

module.exports = { checkDeckRamp };
