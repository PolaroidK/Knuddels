"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");

module.exports = async function checkWishReadability({ win, evaluate, delay, work, capture }) {
  const size = win.getSize(), zoom = win.webContents.getZoomFactor();
  await evaluate(`(async () => {
    qa.clearQueue(); qa.wishControlEnabled=true; qa.wishCommands=[];
    await qa.libraryChanged({kind:'music',catalog:{folderName:'Lesbarkeitsprüfung',skipped:0,issues:[],tracks:[
      {id:'readable',title:'Ain’t Nobody',artist:'Rufus & Chaka Khan',duration:201},
      {id:'long-readable',title:'Ein langer Titel mit einem ausführlichen Versionszusatz (Originalaufnahme)',artist:'Beispielensemble mit einem langen Gastinterpreten',duration:240}
    ]}});
    await qa.refreshWishLibrary(); await qa.refreshWishActions();
    wishQueue.insert(['readable']); queueChanged();
    await loadTrack('A','readable',false); await loadTrack('B','long-readable',false);
    await qa.receiveWishes([{submissionId:'readability',position:1,state:'preparing',text:"Ain't nobody - Rufus & Chaka Khan",origin:'knuddels',displayName:'Beispielhörer mit einem langen Namen'}]);
  })()`);
  try {
    for (const mode of ["dark", "light"]) {
      for (const [width, height, scale] of [[1758,920,1],[1280,720,1],[960,720,1],[1758,1080,1.5]]) {
        win.setSize(width,height); win.webContents.setZoomFactor(scale);
        await evaluate(`qa.setMode('${mode}')`); await delay(100);
        const metrics = await evaluate(`(() => {
          const row=document.querySelector('#wishes-list .wish-row'),heading=row.querySelector('strong'),detail=row.querySelector('.wish-detail'),controls=row.querySelector('.wish-row-controls');
          const h=heading.getBoundingClientRect(),d=detail.getBoundingClientRect(),c=controls.getBoundingClientRect(),r=row.getBoundingClientRect();
          return {source:detail.textContent,title:heading.textContent,status:row.querySelector('.wish-state').textContent,
            separateRows:d.top>=h.bottom-.5&&c.top>=d.bottom-.5,
            complete:[heading,detail,controls,row].every(node=>node.scrollWidth<=node.clientWidth+1&&node.scrollHeight<=node.clientHeight+1),
            inside:d.left>=r.left&&d.right<=r.right&&c.right<=r.right,
            noRedundantQueue:!row.textContent.includes('Warteschlange'),
            decks:['a','b'].map(name=>{const info=document.querySelector('.deck-'+name+' .track-info'),title=document.querySelector('#deck-'+name+'-title'),artist=document.querySelector('#deck-'+name+'-artist'),bounds=info.getBoundingClientRect(),bar=document.querySelector('.deck-'+name+' .playback-bar').getBoundingClientRect();
              const artistBounds=artist.getBoundingClientRect();
              return {titleSize:parseFloat(getComputedStyle(title).fontSize),artistSize:parseFloat(getComputedStyle(artist).fontSize),safe:bounds.top>=document.querySelector('.deck-'+name+' .deck-top').getBoundingClientRect().bottom&&bounds.bottom<=bar.top,artistVisible:artistBounds.top>=bounds.top&&artistBounds.bottom<=bounds.bottom+.5&&artistBounds.height>=17,wrap:getComputedStyle(title).overflowWrap,overflow:getComputedStyle(info).overflowY};})};
        })()`);
        assert.match(metrics.source,/Knuddels · von Beispielhörer mit einem langen Namen/);
        assert.equal(metrics.status,"Vorbereitung");
        assert.ok(metrics.separateRows&&metrics.complete&&metrics.inside,`${width}/${scale}/${mode}: Titel, Herkunft und Bedienung bleiben vollständig lesbar: ${JSON.stringify(metrics)}`);
        assert.equal(metrics.noRedundantQueue,true);
        for (const deck of metrics.decks) {
          assert.ok(deck.titleSize>=22&&deck.artistSize>=17,"Titel und Interpret sind deutlich größer");
          assert.ok(deck.safe,"Decktext überlagert weder Kopf noch Wiedergaberegler");
          assert.ok(deck.artistVisible,"auch bei langen Titeln bleibt der Interpret sichtbar");
          assert.equal(deck.wrap,"anywhere"); assert.equal(deck.overflow,"auto");
        }
        await fs.writeFile(path.join(work,`studio-readability-${mode}-${width}-${scale}.png`),(await capture()).toPNG());
      }
    }
    await evaluate(`(async()=>{
      qa.clearQueue();
      await qa.receiveWishes([{submissionId:'typo-review',position:1,state:'queued',wishRevision:1,sourceUpdatedAt:100,text:"Ain't nobody - Rufus & Chake Khan",origin:'knuddels',displayName:'Beispielhörer'}]);
      await qa.refreshWishActions();
      document.querySelector('#wishes-list .wish-add').click();
    })()`);
    assert.equal(await evaluate("document.querySelector('#wish-plan-dialog').open"),true,"auch ein einzelner Tippfehlervorschlag verlangt eine Auswahlbestätigung");
    assert.match(await evaluate("document.querySelector('#wish-plan-version').textContent"),/Rufus & Chaka Khan/);
    assert.match(await evaluate("document.querySelector('#wish-plan-note').textContent"),/Schreibweise weicht ab/);
    assert.equal(await evaluate("qa.wishCommands.length"),0,"bloßes Öffnen übermittelt keine Wunschaktion");
    assert.deepEqual(await evaluate("qa.wishSnapshot().queue"),[],"Tippfehlervorschläge binden keine Aufnahme automatisch");
    await evaluate("document.querySelector('#wish-plan-cancel').click()");
    assert.equal(await evaluate("qa.wishCommands.length"),0,"Abbrechen übernimmt keinen Vorschlag");
    await evaluate("document.querySelector('#wishes-list .wish-add').click();document.querySelector('#wish-plan-confirm').click()");
    await delay(30);
    assert.equal(await evaluate("qa.wishCommands.length"),1);
    assert.equal(await evaluate("qa.wishCommands[0].action"),"accept");
    assert.deepEqual(await evaluate("qa.wishSnapshot().queue"),[],"auch die ausdrückliche Tippfehlerauswahl wartet auf den dauerhaften Beleg");
    await evaluate("qa.wishes[0].state='received';qa.wishes[0].wishRevision=2;qa.wishes[0].sourceUpdatedAt=101;qa.wishCommands[0].state='applied';qa.wishCommands[0].projectionReady=true;qa.wishCommands[0].wishActive=true;qa.refreshWishActions()");
    assert.deepEqual(await evaluate("qa.wishSnapshot().queue"),["readable"],"die bestätigte Auswahl bindet die richtige vorhandene Aufnahme");
    assert.equal(await evaluate("document.querySelector('#wishes-list .wish-match-hint')===null"),true,"eine bereits geprüfte Aufnahme verlangt keine erneute Prüfung");
    await evaluate("qa.clearQueue();qa.wishControlEnabled=false;qa.resetWishActions()");
  } finally {
    win.webContents.setZoomFactor(zoom); win.setSize(...size);
    await evaluate("qa.setMode('dark');qa.receiveWishes([])");
  }
  console.log("Wunschlesbarkeit: drei getrennte Zeilen, lange Herkunft, große Decktexte, Tippfehlerauswahl, Hell/Dunkel und 150 % geprüft.");
};
