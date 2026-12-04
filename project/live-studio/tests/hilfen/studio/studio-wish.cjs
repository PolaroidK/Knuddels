"use strict";
// Musikwünsche: Abgleich, Einplanung, Bestätigung, Rückmeldungen und automatische Wunschregie.
// Läuft im Hauptprozess der isolierten Studio-Simulation; ctx stammt aus studio-preview-session.cjs.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");

// Wunschliste, Fehlbestand, Versionen und bestätigte Wunschaktionen.
async function checkWishes(ctx) {
  const { win, evaluate, snapshot, waitFor, waitForShow, delay, work, captureStudioPage } = ctx;
  await evaluate("qa.closeMicrophone(); qa.libraryChanged({kind:'music',catalog:{folderName:'Wunschtest',skipped:0,issues:[],tracks:[{id:'wish-existing',title:'Über den Wolken',artist:'Grüße',duration:180}]}})");
  const requested = [{submissionId:'later',state:'queued',position:2,text:'Neue Band - Neuer Titel',origin:'android',displayName:'Hörer A'},
    {submissionId:'existing',state:'queued',position:1,text:'GRÜSSE – Über den Wolken',origin:'web',displayName:'Hörerin B'},
    {submissionId:'legacy',state:'received',position:null}];
  // Schreibweise bleibt semantisch exakt: ß wird nicht pauschal in ss umgeschrieben.
  requested[1].text = 'Grüße – Über den Wolken';
  await evaluate(`qa.receiveWishes(${JSON.stringify(requested)})`);
  let wishState = await evaluate("qa.wishSnapshot()");
  assert.deepEqual(wishState.all,['existing','later','legacy']); assert.deepEqual(wishState.missing,['later']);
  assert.match(wishState.upperText,/Web · von Hörerin B/);
  assert.match(wishState.upperText,/Android · von Hörer A/);
  assert.doesNotMatch(wishState.upperText,/Fehlt/,'Der Fehlbestand steht ausschließlich in seiner eigenen Liste.');
  requested[1].displayName = 'Geänderter Name';
  await evaluate(`qa.receiveWishes(${JSON.stringify(requested)})`);
  assert.match((await evaluate('qa.wishSnapshot()')).upperText, /Web · von Geänderter Name/,
    'Auch eine reine Namensänderung aktualisiert die tatsächliche Oberfläche.');
  assert.match(wishState.text,/Titel noch unbekannt/);
  assert.doesNotMatch(wishState.text,/Ergänzend|wird automatisch|Knuddels-Reihenfolge/,'Erklärungen stehen in der Hilfe');
  await evaluate("document.querySelector('[data-wish-id=existing] .wish-add').click()");
  assert.ok((await evaluate("qa.wishSnapshot()")).queue.includes('wish-existing'));
  await evaluate("qa.versionCatalog={folderName:'Wunschtest',skipped:0,issues:[],tracks:[{id:'wish-existing',title:'Über den Wolken',artist:'Grüße',duration:180},{id:'wish-version',title:'Über den Wolken',artist:'Grüße',album:'Live',duration:200}]};qa.libraryChanged({kind:'music',catalog:structuredClone(qa.versionCatalog)})");
  await evaluate("qa.clearQueue();document.querySelector('[data-wish-id=existing] .wish-add').click();const version=document.querySelector('#wish-plan-version');version.value='wish-version';version.focus();qa.versionCatalog.tracks[1].album='Konzert';qa.libraryChanged({kind:'music',catalog:structuredClone(qa.versionCatalog)})");
  assert.equal(await evaluate("document.querySelector('#wish-plan-version').value"),'wish-version','Versionswahl bleibt beim Hintergrundabgleich erhalten');
  assert.equal(await evaluate("document.activeElement.tagName"),'SELECT');
  assert.match(await evaluate("document.querySelector('#wish-plan-version').selectedOptions[0].textContent"),/Konzert/);
  await evaluate("document.querySelector('#wish-plan-confirm').click()");
  assert.ok((await evaluate("qa.wishSnapshot()")).queue.includes('wish-version'),'die gewählte Version wird übernommen');
  await evaluate("qa.libraryChanged({kind:'music',catalog:{folderName:'Wunschtest',skipped:0,issues:[],tracks:[{id:'wish-existing',title:'Über den Wolken',artist:'Grüße',duration:180},{id:'wish-new',title:'Neuer Titel',artist:'Neue Band',duration:150}]}})");
  wishState=await evaluate("qa.wishSnapshot()");
  assert.deepEqual(wishState.missing,[],"hinzugefügte Musik aktualisiert die Ergänzung ohne Wunschmeldung");
  assert.deepEqual(wishState.all,['existing','later','legacy']);
  await evaluate("qa.libraryChanged({kind:'music',catalog:{folderName:'Wunschtest',skipped:0,issues:[],tracks:[{id:'wish-existing',title:'Über den Wolken',artist:'Grüße',duration:180},{id:'wish-new',title:'Anderer Titel',artist:'Neue Band',duration:150}]}})");
  assert.deepEqual((await evaluate("qa.wishSnapshot()")).missing,['later'],"geänderte Titelmetadaten erneuern den Abgleich");
  await evaluate("qa.libraryChanged({kind:'music',catalog:{folderName:'Wunschtest',skipped:0,issues:[],tracks:[]}})");
  assert.deepEqual((await evaluate("qa.wishSnapshot()")).missing,['existing','later'],"entfernte Musik wird erneut als fehlend angezeigt");
  await evaluate(`qa.receiveWishes(${JSON.stringify([ {...requested[0],position:1}, {...requested[1],position:2}, requested[2] ])})`);
  assert.deepEqual((await evaluate("qa.wishSnapshot()")).all,['later','existing','legacy']);
  await evaluate(`qa.receiveWishes(${JSON.stringify([requested[0], requested[2]])})`);
  assert.deepEqual((await evaluate("qa.wishSnapshot()")).all,['later','legacy'],"erledigte Wünsche verschwinden aus der aktiven Ansicht");
  await evaluate("qa.failWishes=true; qa.receiveWishes(qa.wishes)");
  assert.match((await evaluate("qa.wishSnapshot()")).text,/Verbindung unterbrochen/);
  await evaluate("qa.failWishes=false; qa.receiveWishes(qa.wishes)");
  await evaluate("(async()=>{await qa.seed(2,false);qa.wishCommands=[];qa.wishControlEnabled=true;await qa.refreshWishLibrary();})()");
  await evaluate("qa.receiveWishes([{submissionId:'ordinary-first',state:'queued',position:1,text:'Studiotest - Prüftitel 2',sourceUpdatedAt:999},{submissionId:'ordinary-second',state:'queued',position:2,text:'Studiotest - Prüftitel 1',sourceUpdatedAt:998}])");
  assert.match(await evaluate("document.querySelector('[data-wish-id=ordinary-first] .wish-local-position').textContent"),/Platz 2/,'gewöhnliche Bibliothekstitel werden ohne manuelle Wunschzuordnung erkannt');
  assert.match(await evaluate("document.querySelector('[data-wish-id=ordinary-second] .wish-order-warning').textContent"),/Vor Wunsch 1/,'abweichende Reihenfolge wird unmittelbar beim Wunsch erklärt');
  assert.equal(await evaluate("document.querySelectorAll('#wishes-list select').length"),0,'keine ständige Auswahlleiste pro Wunsch');
  await evaluate("document.querySelector('[data-wish-id=ordinary-second] .wish-locate').click()");
  assert.equal(await evaluate("document.activeElement.dataset.queueIndex"),'0','Positionsaktion fokussiert die tatsächliche Musikzeile');
  assert.equal(await evaluate("qa.wishCommands.length"),0,'lokale Erkennung ändert keine gemeinsame Wunschregie');
  await evaluate("renderLibrary()");
  assert.equal(await evaluate("[...document.querySelectorAll('.wish-row-controls .wish-locate')].every(node=>node.getBoundingClientRect().width>=80&&node.getBoundingClientRect().height>=24)"),true,'kompakte Positionsaktionen bleiben direkt erreichbar');
  for (const mode of ['dark','light']) {
    await evaluate(`qa.setMode('${mode}')`); win.webContents.invalidate(); await delay(120);
    await fs.writeFile(path.join(work,`studio-wish-positions-${mode}.png`),(await captureStudioPage()).toPNG());
  }
  await evaluate("qa.start();qa.tick()"); await delay(200);
  await evaluate("qa.tick()");
  assert.match(await evaluate("document.querySelector('[data-wish-id=ordinary-second] .wish-local-position').textContent"),/Läuft jetzt · Deck A/,'die wirkliche Wiedergabe aktualisiert den Wunsch automatisch');
  await evaluate("qa.seed(2,false)");
  await evaluate("qa.receiveWishes([{submissionId:'knuddels:42',state:'queued',position:1,text:'Studiotest - Prüftitel 3',sourceUpdatedAt:1000,origin:'knuddels',displayName:'Prüfhörer'}]);qa.refreshWishActions()");
  await evaluate("document.querySelector('#wishes-list .wish-add').click()");
  assert.equal(await evaluate("document.querySelector('#wish-plan-dialog').open"),false,'eine eindeutige Aufnahme wird direkt eingeplant');
  for (const mode of ['dark','light']) {
    await evaluate(`qa.setMode('${mode}')`); win.webContents.invalidate(); await delay(120);
    const bounds=await evaluate("(()=>{const d=document.querySelector('.wishes-panel').getBoundingClientRect();return {left:d.left,right:d.right,top:d.top,bottom:d.bottom,width:innerWidth,height:innerHeight,overflow:document.querySelector('.wishes-panel').scrollWidth>document.querySelector('.wishes-panel').clientWidth}})()");
    assert.ok(bounds.left>=0&&bounds.right<=bounds.width&&bounds.top>=0&&bounds.bottom<=bounds.height&&!bounds.overflow,'Wunschplanung bleibt vollständig sichtbar');
    await fs.writeFile(path.join(work,`studio-wish-plan-${mode}.png`),(await captureStudioPage()).toPNG());
  }
  await delay(30);
  assert.equal(await evaluate('qa.wishCommands.length'),1);
  assert.deepEqual(await evaluate('qa.wishSnapshot().queue'),['track-1','track-2'],'ohne Knuddels-Bestätigung keine lokale Übernahme');
  await evaluate("qa.wishCommands[0].state='applied';qa.wishCommands[0].projectionReady=false;qa.wishCommands[0].wishActive=null;qa.refreshWishActions()");
  assert.deepEqual(await evaluate('qa.wishSnapshot().queue'),['track-1','track-2'],'die Rückprojektion wird ebenfalls abgewartet');
  await evaluate("qa.wishes[0].state='received';qa.wishes[0].sourceUpdatedAt=1001;qa.wishCommands[0].projectionReady=true;qa.wishCommands[0].wishActive=true;qa.refreshWishActions()");
  assert.deepEqual(await evaluate('qa.wishSnapshot().queue'),['track-1','track-2','track-3']);
  assert.equal(await evaluate("document.querySelector('#wishes-list .wish-add')===null"),true,'bestätigter Wunsch kann nicht doppelt eingeplant werden');
  assert.match(await evaluate("document.querySelector('#wishes-list .wish-local-position').textContent"),/Platz 3/);
  assert.equal(await evaluate("document.querySelector('#wish-actions-status').hidden"),true,'Bestätigung steht nicht pauschal unter der Wunschliste');
  assert.equal(await evaluate("document.querySelector('#wishes-list .wish-feedback')"),null,'Erfolgsquittungen verändern die Wunschzeilen nicht');
  assert.match(await evaluate("document.querySelector('#wishes-list .wish-state').textContent"),/Angenommen/);
  assert.deepEqual(await evaluate("[...document.querySelectorAll('#wishes-list [data-wish-action]')].map(b=>b.textContent)"),['Vorbereitung']);
  assert.equal(await evaluate("document.querySelector('#wishes-list [data-wish-action=prepare] svg').getAttribute('aria-hidden')"),'true','sichtbarer Text benennt die Aktion, ihr Icon ist dekorativ');
  await evaluate("qa.receiveWishes([...qa.wishes,{submissionId:'knuddels:43',state:'queued',position:2,text:'Studiotest - Prüftitel 4',sourceUpdatedAt:1001,origin:'knuddels'}])");
  await evaluate("document.querySelector('[data-wish-id=\\\"knuddels:43\\\"] .wish-add').click()");
  await delay(30);
  assert.equal(await evaluate("document.querySelectorAll('#wishes-list .wish-feedback').length"),0,'Speichern, Warten und Erfolgsquittungen bleiben im Hintergrund');
  await evaluate("qa.wishCommands[1].state='applied';qa.wishCommands[1].projectionReady=true;qa.wishCommands[1].wishActive=true;qa.wishes[1].state='received';qa.wishes[1].sourceUpdatedAt=1002;qa.refreshWishActions()");
  assert.deepEqual(await evaluate('qa.wishSnapshot().queue'),['track-1','track-2','track-3','track-4']);
  await evaluate("qa.wishes[0].position=2;qa.wishes[1].position=1;qa.receiveWishes(qa.wishes)");
  assert.deepEqual(await evaluate('qa.wishSnapshot().queue'),['track-1','track-2','track-3','track-4'],'Statusmeldungen sortieren die Musikwarteschlange nicht um');
  await evaluate("qa.receiveWishes(qa.wishes.filter(item=>item.submissionId!=='knuddels:42'))");
  assert.deepEqual(await evaluate('qa.wishSnapshot().queue'),['track-1','track-2','track-4'],'native Entfernung wird lokal übernommen');
  await evaluate("document.querySelector('#wishes-list [data-wish-action=prepare]').click()"); await delay(30);
  await evaluate("qa.wishCommands[2].state='rejected';qa.wishCommands[2].reason='stale_wish';qa.refreshWishActions()");
  assert.match(await evaluate("document.querySelector('#wishes-list .wish-feedback').textContent"),/inzwischen in der Wunschliste geändert/);
  assert.equal(await evaluate("document.querySelector('#wish-actions-status').hidden"),true);
  for (const mode of ['dark','light']) {
    await evaluate(`qa.setMode('${mode}')`); win.webContents.invalidate(); await delay(120);
    const feedbackBounds=await evaluate("(()=>{const row=document.querySelector('#wishes-list .wish-row'),heading=row.querySelector('strong').getBoundingClientRect(),note=row.querySelector('.wish-feedback').getBoundingClientRect(),bounds=row.getBoundingClientRect();return {belowTitle:note.top>=heading.bottom,insideRow:note.bottom<=bounds.bottom&&note.right<=bounds.right}})()");
    assert.ok(feedbackBounds.belowTitle&&feedbackBounds.insideRow,'Die Rückmeldung steht innerhalb des zugehörigen Wunsches unter seinem Titel');
    await fs.writeFile(path.join(work,`studio-wish-feedback-${mode}.png`),(await captureStudioPage()).toPNG());
  }
  await evaluate("while(queue.length)wishQueue.consumeHead();queueChanged();renderWishes()");
  assert.match(await evaluate("document.querySelector('#wishes-list .wish-local-position').textContent"),/Bereits übernommen/,'Deckwechsel verliert die ausdrückliche Wunschübernahme nicht');
  assert.equal(await evaluate("document.querySelector('#wishes-list .wish-add')===null"),true,'verbrauchte Wunschaufnahme wird nicht erneut angeboten');
  assert.equal(await evaluate("!!document.querySelector('#wishes-list [data-wish-action=done]')"),true,'Abschluss bleibt direkt erreichbar');
  await evaluate("qa.receiveWishes([{submissionId:'historical-playing',state:'playing',position:1,text:'Historischer offener Wunsch'},{submissionId:'historical-discarded',state:'discarded',position:2,text:'Historisch verworfen'},{submissionId:'historical-done',state:'done',position:3,text:'Historisch gespielt'},{submissionId:'new-queued',state:'queued',position:2,text:'Neuer Eingang'}])");
  assert.match(await evaluate("document.querySelector('[data-wish-id=historical-playing] .wish-state').textContent"),/Vorbereitung/);
  assert.equal(await evaluate("document.querySelector('[data-wish-id=historical-playing] [data-wish-action=done]').textContent"),'Gespielt','historischer laufender Wunsch braucht einen ausdrücklichen Abschluss');
  assert.equal(await evaluate("!!document.querySelector('[data-wish-id=historical-discarded], [data-wish-id=historical-done]')"),false);
  assert.equal(await evaluate("document.querySelector('[data-wish-id=new-queued] [data-wish-action=accept]').textContent"),'Annehmen');
  assert.equal(await evaluate("!!document.querySelector('#wishes-list details, #wishes-list [data-wish-action=defer], #wishes-list [data-wish-action=playing], #wishes-list [data-wish-action=discard]')"),false,'nur drei reguläre Stufen ohne weiteres Menü');
  // Echte Komponentenkoordination: Queue -> Vorbereitung, aktives Deck -> Gespielt.
  await evaluate("(async()=>{await qa.seed(2,false);qa.wishCommands=[];qa.setBroadcastState('live');qa.controlListeners.forEach(listener=>listener({confirmed:true}));await qa.refreshWishLibrary();await qa.receiveWishes([{submissionId:'auto-a',state:'received',position:1,wishRevision:1,sourceUpdatedAt:2000,text:'Studiotest - Prüftitel 1'}]);await qa.refreshWishActions();})()");
  await waitFor(()=>evaluate("qa.wishCommands.length===1"),'angenommener Titel in der Queue löst Vorbereitung aus');
  assert.equal(await evaluate("qa.wishCommands[0].action"),'prepare');
  await evaluate("qa.wishes[0].state='preparing';qa.wishes[0].wishRevision=2;qa.wishCommands[0].state='applied';qa.wishCommands[0].projectionReady=true;qa.wishCommands[0].wishActive=true;qa.refreshWishActions()");
  await evaluate("(async()=>{await loadTrack('A','track-1',false);await loadTrack('B','track-2',false);qa.tick()})()");
  await delay(30);assert.equal(await evaluate("qa.wishCommands.length"),1,'bloßes Vorladen schließt keinen Wunsch ab');
  await evaluate("qa.native.A.playing=true;qa.tick()");
  await waitFor(()=>evaluate("qa.wishCommands.length===2"),'aktive Wiedergabe auf Deck A löst Gespielt aus');
  assert.equal(await evaluate("qa.wishCommands[1].action"),'done');
  await evaluate("qa.wishes=[];qa.wishCommands[1].state='applied';qa.wishCommands[1].projectionReady=true;qa.wishCommands[1].wishActive=false;qa.refreshWishActions()");
  await evaluate("qa.receiveWishes([{submissionId:'auto-b',state:'queued',position:1,wishRevision:1,sourceUpdatedAt:2001,text:'Studiotest - Prüftitel 2'}])");
  await delay(30);assert.equal(await evaluate("qa.wishCommands.length"),2,'nicht angenommener Queueeintrag wird nicht automatisch vorbereitet');
  await evaluate("qa.native.B.playing=true;qa.tick()");
  await waitFor(()=>evaluate("qa.wishCommands.length===3"),'aktive Wiedergabe auf Deck B löst Gespielt aus');
  assert.equal(await evaluate("qa.wishCommands[2].action"),'done');
  await evaluate("qa.wishes=[];qa.wishCommands[2].state='applied';qa.wishCommands[2].projectionReady=true;qa.wishCommands[2].wishActive=false;qa.refreshWishActions()");
  await evaluate("qa.controlListeners.forEach(listener=>listener({confirmed:false}));qa.setBroadcastState('offline')");
  // Angepasste Spalten und vollständiges Aktionsmenü im kleinen Fenster.
  win.setSize(1454,760);await evaluate("qa.seed(2,false)");await delay(60);
  const queueScroll=await evaluate("(()=>{const list=document.querySelector('#queue-list');list.scrollLeft=120;return {left:list.scrollLeft,overflow:list.scrollWidth>list.clientWidth}})()");
  await delay(40);
  assert.equal(queueScroll.overflow,false,'die Warteschlange passt ihre Spalten an die Panelbreite an');
  assert.equal(queueScroll.left,0,'es ist kein horizontaler Bildlauf erforderlich');
  assert.equal(await evaluate("document.querySelector('.queue-header-scroll').scrollLeft"),queueScroll.left,'Spaltenüberschrift folgt dem horizontalen Bildlauf');
  await evaluate("document.querySelector('#queue-list .row-menu-toggle').click()");
  const menu=await evaluate("(()=>{const m=document.querySelector('#queue-list .row-action-menu:not([hidden])'),b=m.getBoundingClientRect();return {fits:m.scrollWidth<=m.clientWidth&&b.left>=0&&b.right<=innerWidth,buttons:[...m.querySelectorAll('button')].every(e=>e.scrollWidth<=e.clientWidth)}})()");
  assert.ok(menu.fits&&menu.buttons,'Warteschlangenaktionen bleiben vollständig lesbar ohne horizontalen Menürollbalken');
  win.webContents.invalidate();await delay(80);
  await fs.writeFile(path.join(work,'studio-queue-menu-small.png'),(await captureStudioPage()).toPNG());
  await evaluate("document.body.click()");
  await evaluate("qa.wishControlEnabled=false;qa.refreshWishActions();qa.seed(0,false);qa.libraryChanged({kind:'music',catalog:{folderName:'Wunschtest',skipped:0,issues:[],tracks:[]}})");
  await evaluate(`qa.receiveWishes(${JSON.stringify([requested[0],requested[2]])})`);
}

// Leere Wunschliste in beiden Farbschemata und Fenstergrößen.
async function checkEmptyWishScreens(ctx) {
  const { win, evaluate, snapshot, waitFor, waitForShow, delay, work, captureStudioPage } = ctx;
  await evaluate("qa.wishControlEnabled=false;qa.resetWishActions();qa.receiveWishes([])");
  for (const [width,height,mode] of [[1758,920,'dark'],[1758,920,'light'],[1454,760,'dark'],[1454,760,'light']]) {
    win.setSize(width,height);await evaluate(`qa.setMode('${mode}')`);await delay(80);
    const panelClip=await evaluate("(()=>{const r=document.querySelector('.wishes-panel').getBoundingClientRect();return {x:Math.floor(r.x),y:Math.floor(r.y),width:Math.ceil(r.width),height:Math.ceil(r.height)};})()");
    await fs.writeFile(path.join(work,`studio-wishes-empty-${mode}-${width}.png`),(await captureStudioPage(panelClip)).toPNG());
  }
  win.setSize(1758,920);await evaluate("qa.setMode('dark')");
}

module.exports = { checkWishes, checkEmptyWishScreens };
