"use strict";

const assert = require("node:assert/strict");

const fs = require("node:fs/promises");

const path = require("node:path");

// Obergrenze für das Warten auf einen erwarteten Zustand, auch auf langsamen Runnern.
const WAIT_LIMIT_MS = 5000;

module.exports = async function checkStudioSurface({ win, evaluate, delay, work, capture }) {

  // Wiederholt Zusicherungen, bis sie zutreffen. Nach der Frist scheitert die letzte mit ihrer eigenen Meldung.
  const eventually = async (check) => {
    const deadline = Date.now() + WAIT_LIMIT_MS;
    for (;;) {
      try { return await check(); } catch (error) {
        if (error.code !== "ERR_ASSERTION" || Date.now() >= deadline) throw error;
      }
      await delay(25);
    }
  };

  // Eingeschwungen: Fenstergröße und Zoom sind angekommen, keine endliche Überblendung läuft,
  // Anordnung und Flächenfarben bleiben über die Ruhezeit unverändert.
  const settled = async (quietMs = 250) => {
    const deadline = Date.now() + WAIT_LIMIT_MS;
    let previous = "", since = Date.now();
    for (;;) {
      const state = await evaluate(`(() => ({
        viewport:[innerWidth,innerHeight],
        moving:document.getAnimations().some(item=>item.playState==='running'&&Number.isFinite(item.effect?.getComputedTiming().endTime)),
        layout:['.topbar','.header-audio','.topbar-right','.deck-a','.deck-b','.public-broadcast','.work-area','.library-panel','.queue-panel','.wishes-panel','#wishes-list'].map(selector=>{
          const item=document.querySelector(selector),r=item.getBoundingClientRect();
          return [r.left,r.top,r.width,r.height,item.scrollHeight,getComputedStyle(item).backgroundColor];
        })}))()`);
      const zoom = win.webContents.getZoomFactor();
      const arrived = win.getContentSize().every((size, index) => Math.abs(state.viewport[index] * zoom - size) <= 2 * zoom);
      const signature = JSON.stringify([state.viewport, state.layout]);
      if (!arrived || state.moving || signature !== previous) since = Date.now();
      else if (Date.now() - since >= quietMs) return true;
      previous = signature;
      if (Date.now() >= deadline) return false;
      await delay(25);
    }
  };

  const saveCapture = async (name) => {
    assert.equal(await settled(), true, `${name}: Oberfläche ist für die Aufnahme nicht eingeschwungen`);
    await fs.writeFile(path.join(work, name), (await capture()).toPNG());
  };

  const loaded = (deck, trackId, message) => eventually(async () => {
    const { decks, native } = await evaluate("qa.snapshot()");
    assert.equal(decks[deck].trackId, trackId, message);
    assert.equal(native[deck].trackId, trackId, message);
  });

  const playing = (deck, expected) => eventually(async () =>
    assert.equal(await evaluate(`qa.snapshot().decks.${deck}.playing`), expected, `Deck ${deck}: Wiedergabezustand`));

  // Beide Bedienwege sperren ihr Element synchron und geben es nach der Antwort wieder frei.
  const released = (selector) => eventually(async () =>
    assert.equal(await evaluate(`document.querySelector(${JSON.stringify(selector)}).disabled`), false, `${selector}: Vorgang abgeschlossen`));

  await evaluate("qa.seed(3,false)");

  await evaluate(`qa.dragQueue = (index, name, entryId) => {

    const data = new DataTransfer(), row = document.querySelectorAll('.queue-row')[index];

    row.dispatchEvent(new DragEvent('dragstart',{bubbles:true,cancelable:true,dataTransfer:data}));

    if (entryId) data.setData('application/x-mischwerk-queue-entry',entryId);

    const target=document.querySelector('.deck-'+name.toLowerCase());

    const over=new DragEvent('dragover',{bubbles:true,cancelable:true,dataTransfer:data});target.dispatchEvent(over);

    target.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:data}));

    row.dispatchEvent(new DragEvent('dragend',{bubbles:true,dataTransfer:data}));

    return over.defaultPrevented;

  };true`);

  assert.equal(await evaluate("qa.dragQueue(0,'A')"), true);

  await loaded("A", "track-1");

  assert.deepEqual(await evaluate("qa.snapshot().queue"), ["track-1", "track-2", "track-3"]);

  await evaluate("document.querySelector('#deck-a-play').click()");await playing("A", true);

  assert.equal(await evaluate("qa.dragQueue(1,'A')"), false, "ein laufendes Deck nimmt keinen Drop an");

  assert.equal(await evaluate("qa.snapshot().decks.A.trackId"), "track-1");

  await evaluate("document.querySelector('#deck-a-play').click()");await playing("A", false);

  assert.equal(await evaluate("qa.dragQueue(1,'A')"), true);

  await loaded("A", "track-2");

  assert.equal(await evaluate("qa.dragQueue(2,'B')"), true);

  await loaded("B", "track-3");

  await evaluate("qa.dragQueue(0,'B','entfernter-eintrag')");

  await delay(30);

  assert.equal(await evaluate("qa.snapshot().decks.B.trackId"), "track-3", "veraltete Drag-Daten laden keinen anderen Queueeintrag");

  await evaluate("wishQueue.insert(['track-1'],undefined,'drag-wish');renderQueue()");

  assert.equal(await evaluate("qa.dragQueue(3,'B')"), true, "Wünsche lassen sich ohne Änderung ihrer Reihenfolge laden");

  await loaded("B", "track-1");

  assert.equal(await evaluate("wishQueue.entries[3].wishId"), "drag-wish");

  await evaluate("document.querySelector('#jingle-monitor-mute').click()");

  await released("#jingle-monitor-mute");

  assert.equal(await evaluate("document.querySelector('#jingle-monitor-mute').getAttribute('aria-pressed')"), "true");

  assert.deepEqual(await evaluate("qa.commands.findLast(c=>c.action==='jingle-monitor')"), {action:"jingle-monitor", muted:true});

  await evaluate("document.querySelector('#jingle-monitor-mute').click()");

  await released("#jingle-monitor-mute");

  assert.equal(await evaluate("document.querySelector('#jingle-monitor-mute').getAttribute('aria-pressed')"), "false");

  await evaluate("qa.seedReadmePreview()");

  for (const mode of ["dark", "light"]) {

    for (const [width,height] of [[1280,720],[1454,760],[1920,1080],[2560,1440],[960,720]]) {

      win.setSize(width,height); await evaluate(`qa.setMode('${mode}')`); await settled();

      await eventually(async () => {

        const geometry = await evaluate(`(() => {

          const rect=s=>{const r=document.querySelector(s).getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width};};

          const all=['.topbar','.deck-a','.deck-b','.work-area','.station-status','.topbar-right','.studio-controls','#jingle-monitor-mute'].map(rect);

          const controls=document.querySelector('.studio-controls'),status=document.querySelector('.station-status');

          return {width:innerWidth,availableWidth:document.querySelector('.app-shell').clientWidth,all,main:rect('.main-area'),panels:qa.panelGeometry(),

            horizontalOverflow:document.documentElement.scrollWidth>innerWidth,

            headerOverlap:rect('.header-audio').right>rect('.topbar-leading').left||rect('.topbar-leading').right>rect('.topbar-right').left,

            brandCenter:(rect('.topbar-leading').left+rect('.topbar-leading').right)/2,
            deckControlsFit:['a','b'].every(deck=>['prev','play','next','eject','seek','mute','volume'].every(control=>{const box=rect('.deck-'+deck),item=rect('#deck-'+deck+'-'+control);return item.left>=box.left&&item.right<=box.right&&item.top>=box.top&&item.bottom<=box.bottom;})),
            audioControlsFit:['#crossfade-duration','#crossfade-toggle','#talk-button','#jingle-monitor-mute','#live-info-open'].every(selector=>rect(selector).left>=rect('.header-audio').left-.5&&rect(selector).right<=rect('.header-audio').right+.5),

            crossfadeBackground:getComputedStyle(controls).backgroundColor,

            crossfadeBorder:getComputedStyle(controls).borderLeftWidth,

            statusBorder:getComputedStyle(status).borderLeftWidth,

            statusBackground:getComputedStyle(status).backgroundColor,

            queueOverflow:document.querySelector('#queue-list').scrollWidth>document.querySelector('#queue-list').clientWidth,

            primaryWishHeight:document.querySelector('[aria-labelledby="wishes-heading"]').getBoundingClientRect().height,

            missingWishHeight:document.querySelector('[aria-labelledby="missing-wishes-heading"]').getBoundingClientRect().height,

            wishesOverflow:document.querySelector('#wishes-list').scrollHeight>document.querySelector('#wishes-list').clientHeight,

            wishMetrics:[document.querySelector('#wishes-list').clientHeight,document.querySelector('#wishes-list').scrollHeight,...[...document.querySelectorAll('#wishes-list .wish-row')].map(row=>row.getBoundingClientRect().height)]};})()`);

        assert.equal(geometry.horizontalOverflow,false, `${width}/${mode}: keine horizontale Fensterüberbreite`);

        assert.equal(geometry.deckControlsFit,true,`${width}/${mode}: alle Deckregler bleiben vollständig erreichbar`);
        assert.equal(geometry.audioControlsFit,true,`${width}/${mode}: Audio-Steuerung und Uhr bleiben innerhalb ihrer Headergruppe`);
        assert.equal(geometry.headerOverlap,false, `${width}/${mode}: die Kopfgruppen überlagern sich nicht: ${JSON.stringify(geometry.all)}`);

        assert.ok(Math.abs(geometry.brandCenter-geometry.width/2)<1,`${width}/${mode}: Radio und Programmtitel bleiben mittig`);

        assert.ok(geometry.all.every(rect=>rect.left>=0&&rect.right<=geometry.width), `${width}/${mode}: alle Hauptgruppen innerhalb des Fensters`);

        assert.ok(geometry.main.width>=geometry.availableWidth-1, "die gesamte verfügbare Fensterbreite wird verwendet: "+JSON.stringify({width,mode,...geometry}));

        assert.equal(geometry.crossfadeBackground,"rgba(0, 0, 0, 0)");

        assert.equal(geometry.statusBackground,"rgba(0, 0, 0, 0)");

        assert.equal(geometry.queueOverflow,false,`${width}/${mode}: keine erzwungene Tabellenüberbreite`);

        assert.ok(geometry.primaryWishHeight>geometry.missingWishHeight,`${width}/${mode}: offene Wünsche erhalten Vorrang vor dem Fehlbestand`);

        const lastWishReachable = await evaluate(`(() => {
          const list=document.querySelector('#wishes-list');
          list.scrollTop=list.scrollHeight;
          const last=list.lastElementChild.getBoundingClientRect(), bounds=list.getBoundingClientRect();
          const reachable=last.bottom<=bounds.bottom+1;
          list.scrollTop=0;
          return reachable;
        })()`);
        assert.equal(lastWishReachable,true,`${width}/${mode}: mehrzeilige Wünsche bleiben bis zum letzten Eintrag erreichbar`);

        assert.equal(geometry.crossfadeBorder,"0px");assert.equal(geometry.statusBorder,"0px");

        if(width>=1280) assert.ok(geometry.panels.every(rect=>rect.bottom<=height),"die Arbeitsbereiche füllen die verfügbare Höhe");

      });

      await saveCapture(`studio-surface-${mode}-${width}.png`);

    }

  }

  win.setSize(1758,920);await evaluate("qa.setMode('dark')");await settled();
  await require("./studio-table-checks.cjs")({win,evaluate,delay});
  await settled();
  assert.ok(await evaluate("(()=>{const a=document.querySelector('.crossfade-label').getBoundingClientRect(),b=document.querySelector('.header-crossfade-row').getBoundingClientRect();return Math.abs(a.left+a.width/2-b.left-b.width/2)<1})()"),'Crossfade-Beschriftung steht zentriert über dem Sekundenfeld');
  assert.equal(await evaluate("Boolean(document.querySelector('#crossfade-decrease,#crossfade-increase'))"),false,'keine zusätzlichen Plus-/Minustasten');
  assert.equal(await evaluate("(()=>{const a=document.querySelector('.crossfade-time').getBoundingClientRect(),b=document.querySelector('.crossfade-activation').getBoundingClientRect();return b.top>=a.bottom&&Math.abs(a.left+a.width/2-b.left-b.width/2)<1})()"),true,'Aktivierung sitzt direkt und mittig unter dem Sekundenfeld');
  assert.equal(await evaluate("(()=>{const a=document.querySelector('#account-chip'),b=document.querySelector('#help-open'),r=a.getBoundingClientRect(),s=b.getBoundingClientRect();return a.parentElement.matches('.topbar-right')&&a.previousElementSibling.id==='broadcast-button'&&r.width===s.width&&r.height===s.height&&getComputedStyle(a).borderRadius===getComputedStyle(b).borderRadius})()"),true,'quadratische Initialen folgen unmittelbar der Sendungsvorbereitung');
  await evaluate("document.querySelector('#crossfade-duration').value='4.5';document.querySelector('#crossfade-duration').dispatchEvent(new Event('input',{bubbles:true}))");
  assert.equal(await evaluate("Number(localStorage.getItem(preferenceKey('crossfade-seconds')))"),4.5,'getippte Sekunden werden gespeichert');
  await evaluate("document.querySelector('#crossfade-duration').value='25';document.querySelector('#crossfade-duration').dispatchEvent(new Event('change',{bubbles:true}))");
  assert.equal(await evaluate("Number(document.querySelector('#crossfade-duration').value)"),20,'Sekunden sind nach oben begrenzt');
  await evaluate("document.querySelector('#crossfade-duration').value='';document.querySelector('#crossfade-duration').dispatchEvent(new Event('change',{bubbles:true}))");
  assert.equal(await evaluate("Number(document.querySelector('#crossfade-duration').value)"),20,'leere Eingabe erhält den letzten gültigen Wert');
  await evaluate("document.querySelector('#crossfade-duration').value='3';document.querySelector('#crossfade-duration').dispatchEvent(new Event('change',{bubbles:true}))");
  assert.equal(await evaluate("[...document.querySelectorAll('.library-panel .table-head > span')].slice(0,5).every(cell=>getComputedStyle(cell).textAlign==='left')"),true,'alle Bibliotheksüberschriften sind linksbündig');
  assert.equal(await evaluate("['.track-title-cell','.track-artist-cell','.track-year-cell','.track-genre-cell','.track-duration'].every(selector=>getComputedStyle(document.querySelector('.library-panel .track-row '+selector)).textAlign==='left')"),true,'Bibliothekswerte folgen derselben Ausrichtung');

  assert.equal(await evaluate("Boolean(document.querySelector('.bottom-strip .broadcast-copy,.bottom-strip .broadcast-dot,.bottom-strip .broadcast-signal'))"),false,"keine zusätzliche Liveübertragungsanzeige in der zweiten Zeile");

  assert.equal(await evaluate("Boolean(document.querySelector('#wishes-help'))"),false,'Wunschhilfe liegt ausschließlich in der interaktiven Hilfe');

  assert.equal(await evaluate("document.querySelector('.mic-block').contains(document.querySelector('#talk-button'))"),true,'Sprechen und Mikrofon bilden eine Gruppe');

  assert.equal(await evaluate("document.querySelector('.header-audio').contains(document.querySelector('#clock'))&&document.querySelector('.header-audio').contains(document.querySelector('.studio-controls'))"),true,'Uhr und Crossfade stehen gemeinsam links');

  assert.equal(await evaluate("document.querySelector('.topbar').contains(document.querySelector('#talk-button'))&&document.querySelector('.topbar').contains(document.querySelector('#jingle-monitor-mute'))"),true,'Sprechen und Jingle-Abhöre stehen im Header');

  assert.equal(await evaluate("document.querySelector('#talk-button').getBoundingClientRect().height===document.querySelector('#jingle-monitor-mute').getBoundingClientRect().height&&document.querySelector('#talk-button').getBoundingClientRect().width===document.querySelector('#jingle-monitor-mute').getBoundingClientRect().width"),true,'Abhör- und Mikrofontasten besitzen gleiche Maße');

  assert.ok(await evaluate("document.querySelector('#talk-button .header-button-label').getBoundingClientRect().width>20"),'Sprechen bleibt bei ausreichender Breite beschriftet');

  assert.equal(await evaluate("Boolean(document.querySelector('.topbar #microphone-settings'))"),false,'keine separate Mikrofon-Einstellungstaste im Header');

  assert.equal(await evaluate("Boolean(document.querySelector('#broadcast-start-dialog #show-topic'))"),false,'Thema wird unabhängig von Intro und Outro bearbeitet');

  await evaluate("document.querySelector('#topic-edit').click();document.querySelector('#show-topic').value='Eigenes Sendethema';document.querySelector('#topic-editor [value=save]').click()");await released("#topic-editor [value=save]");

  assert.equal(await evaluate("!document.querySelector('#topic-editor').hidden"),false);

  assert.equal(await evaluate("qa.showSelection.topic"),'Eigenes Sendethema');

  await evaluate("qa.failShowSave=true;document.querySelector('#topic-edit').click();document.querySelector('#show-topic').value='Nicht bestätigt';document.querySelector('#topic-editor [value=save]').click()");await released("#topic-editor [value=save]");

  assert.equal(await evaluate("!document.querySelector('#topic-editor').hidden"),true,'Speicherfehler bleibt im Themeneditor sichtbar');

  assert.equal(await evaluate("qa.showSelection.topic"),'Eigenes Sendethema');

  await evaluate("qa.failShowSave=false;document.querySelector('#topic-editor [value=cancel]').click()");await delay(30);

  await evaluate("qa.setBroadcastState('live');qa.failTopic=true;document.querySelector('#topic-edit').click();document.querySelector('#show-topic').value='Unbestätigtes Live-Thema';document.querySelector('#topic-editor [value=save]').click()");await released("#topic-editor [value=save]");

  assert.equal(await evaluate("!document.querySelector('#topic-editor').hidden"),true,'fehlende öffentliche Bestätigung hält den Themeneditor offen');

  assert.equal(await evaluate("qa.showSelection.topic"),'Eigenes Sendethema','fehlgeschlagene Live-Änderung überschreibt die gespeicherte Auswahl nicht');

  await evaluate("qa.failTopic=false;document.querySelector('#topic-editor [value=save]').click()");await released("#topic-editor [value=save]");

  assert.equal(await evaluate("!document.querySelector('#topic-editor').hidden"),false);

  assert.equal(await evaluate("qa.topicCalls.at(-1)"),'Unbestätigtes Live-Thema');

  assert.equal(await evaluate("qa.showSelection.topic"),'Unbestätigtes Live-Thema');

  await evaluate("qa.setBroadcastState('offline');document.querySelector('#wishes-list .wish-locate').click()");

  const focusFrame=await evaluate("(()=>{const row=document.activeElement,r=row.getBoundingClientRect(),n=row.firstElementChild?.getBoundingClientRect();return {row:row.className,padding:n?n.left-r.left:0,outline:getComputedStyle(row).outlineStyle,shadow:getComputedStyle(row).boxShadow}})()");

  assert.ok(focusFrame.row.includes('queue-row')&&focusFrame.padding>=5&&focusFrame.outline==='none'&&focusFrame.shadow!=='none','Positionsrahmen liegt mit Innenabstand in der richtigen Warteschlangenzeile: '+JSON.stringify(focusFrame));

  const themes = await evaluate("MischwerkColorThemes.themes.map(theme=>theme.id)");

  for (const theme of themes) for (const mode of ["dark","light"]) {

    await evaluate(`setTheme('${theme}');qa.setMode('${mode}');qa.setBroadcastState('live')`);

    await eventually(async () => {

      const colors = await evaluate(`(() => {

        const canvas=document.createElement('canvas'),context=canvas.getContext('2d',{willReadFrequently:true});canvas.width=canvas.height=1;

        const rgb=value=>{context.clearRect(0,0,1,1);context.fillStyle=value;context.fillRect(0,0,1,1);return [...context.getImageData(0,0,1,1).data];};

        const variables=getComputedStyle(document.documentElement),token=name=>rgb(variables.getPropertyValue(name).trim());

        const panelColors=['.deck-a','.deck-b','.public-broadcast','.library-panel','.queue-panel','.wishes-panel'].map(selector=>rgb(getComputedStyle(document.querySelector(selector)).backgroundColor));

        return {panelColors,panel:token('--panel'),live:rgb(getComputedStyle(document.querySelector('#station-state-label')).color),expectedLive:token('--status-live'),

          buttons:['#theme-settings','#help-open'].map(selector=>rgb(getComputedStyle(document.querySelector(selector)).backgroundColor)),control:token('--surface-control')};})()`);

      assert.ok(colors.panelColors.every(color=>JSON.stringify(color)===JSON.stringify(colors.panel)),`${theme}/${mode}: alle Flächen verwenden das aktuelle Theme`);

      assert.ok(colors.buttons.every(color=>JSON.stringify(color)===JSON.stringify(colors.control)),`${theme}/${mode}: gemeinsame Schaltflächen verwenden die aktuellen Tokens`);

      assert.deepEqual(colors.live,colors.expectedLive,`${theme}/${mode}: ON AIR verwendet die semantische Statusfarbe`);

    });

  }

  await evaluate("setTheme('orange');qa.setMode('dark');qa.setBroadcastState('live')");

  await saveCapture('studio-surface-live-dark.png');

  await evaluate("qa.setMode('light')");

  await saveCapture('studio-surface-live-light.png');

  await evaluate("qa.setBroadcastState('offline');qa.setMode('dark')");

  for(const zoom of [.8,1.25,1.5]) {

    win.setSize(1280,720);win.webContents.setZoomFactor(zoom);await settled();

    await eventually(async () => {

      assert.equal(await evaluate("document.documentElement.scrollWidth>innerWidth"),false,`${zoom}: keine horizontale Fensterüberbreite beim Zoomen`);

      assert.equal(await evaluate("['#broadcast-button','#crossfade-toggle','#talk-button','#jingle-monitor-mute','#theme-settings'].every(selector=>{const r=document.querySelector(selector).getBoundingClientRect();return r.width>0&&r.height>0&&r.left>=0&&r.right<=innerWidth;})"),true,`${zoom}: zentrale Funktionen bleiben im Zoom erreichbar`);

    });

  }

  win.webContents.setZoomFactor(1);win.setSize(1758,920);await settled();

  win.webContents.debugger.attach("1.3");

  try {

    await win.webContents.debugger.sendCommand("DOM.enable");

    await win.webContents.debugger.sendCommand("CSS.enable");

    const {root} = await win.webContents.debugger.sendCommand("DOM.getDocument");

    for(const mode of ["dark","light"]) {

      await evaluate(`qa.setMode('${mode}')`);await settled();

      for(const selector of ["#theme-settings","#help-open","#jingle-monitor-mute","#crossfade-toggle","#account-chip","#deck-a-play","#deck-a-mute","#clear-queue"]) {

        const {nodeId}=await win.webContents.debugger.sendCommand("DOM.querySelector",{nodeId:root.nodeId,selector});

        const before=await evaluate(`getComputedStyle(document.querySelector('${selector}')).backgroundColor`);

        await win.webContents.debugger.sendCommand("CSS.forcePseudoState",{nodeId,forcedPseudoClasses:["hover"]});

        await eventually(async () => {

          const after=await evaluate(`getComputedStyle(document.querySelector('${selector}')).backgroundColor`);

          assert.notEqual(after,before,`${mode}/${selector}: sichtbares gemeinsames Aufleuchten`);

        });

        await win.webContents.debugger.sendCommand("CSS.forcePseudoState",{nodeId,forcedPseudoClasses:[]});

      }

    }

  } finally {win.webContents.debugger.detach();}

  assert.equal(await evaluate("document.querySelectorAll('.main-area .brand-mark').length"),1);

  assert.equal(await evaluate("Boolean(document.querySelector('.station-artwork'))"),false);

  assert.equal(await evaluate("document.querySelector('#settings-dialog').contains(document.querySelector('#quit-application'))"),true);

  await evaluate("document.querySelector('#theme-settings').click();document.querySelector('#quit-application').click()");

  assert.equal(await evaluate("document.querySelector('#confirmation-dialog').open"),true,"Beenden bleibt in den Einstellungen erreichbar und wird bestätigt");

  await evaluate("document.querySelector('#confirmation-cancel').click();document.querySelector('#settings-dialog').close()");

  await evaluate("qa.setMode('dark');qa.seed(0,false)");

  console.log("Gemeinsame Oberfläche: 5 Fenstergrößen, alle 8 Themes in beiden Modi, Zoom, einheitlicher Hover, Queue-Drops und lokale Jingle-Abhöre geprüft.");

};
