"use strict";
// Konto: Initialenmenü, Kontoeinstellungen, Abmelden und erneute Anmeldung.
// Läuft im Hauptprozess der isolierten Studio-Simulation; ctx stammt aus studio-preview-session.cjs.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");

// Kontomenü per Maus und Tastatur in beiden Farbschemata, Konto ohne vollständigen Namen.
async function checkAccountMenu(ctx) {
  const { win, evaluate, snapshot, waitFor, waitForShow, delay, work, captureStudioPage } = ctx;
  for (const mode of ['dark','light']) {
    await evaluate(`qa.setMode('${mode}'); document.querySelector('#account-chip').click()`);
    await waitFor(state=>state.accountMenuOpen,'Initialenkreis öffnet das Kontomenü');
    const menu=await evaluate("(()=>{const m=document.querySelector('#account-menu'),a=document.querySelector('#account-chip'),r=m.getBoundingClientRect();return {expanded:a.getAttribute('aria-expanded'),left:r.left,right:r.right,bottom:r.bottom,top:r.top,anchorBottom:a.getBoundingClientRect().bottom,width:innerWidth,height:innerHeight,focused:document.activeElement.id,items:[...m.querySelectorAll('[role=menuitem]')].map(x=>x.textContent)}})()");
    assert.deepEqual(menu.items,['Kontoeinstellungen','Abmelden']);
    assert.equal(menu.expanded,'true');
    assert.equal(menu.focused,'account-settings-open');
    assert.ok(menu.left>=0&&menu.right<=menu.width&&menu.bottom<=menu.height&&menu.top>=menu.anchorBottom,'Kontomenü bleibt unter den Initialen vollständig im Fenster');
    // Der Offscreen-Compositor übernimmt den Dialog-/Popoverwechsel nach dem DOM.
    win.webContents.invalidate(); await delay(120);
    await fs.writeFile(path.join(work,`studio-account-menu-${mode}.png`),(await captureStudioPage()).toPNG());
    if (mode==='dark') {
      const clip=await evaluate("(()=>{const a=document.querySelector('#account-chip').getBoundingClientRect(),m=document.querySelector('#account-menu').getBoundingClientRect();return {x:Math.floor(a.left-12),y:Math.floor(a.top-12),width:Math.ceil(m.width+24),height:Math.ceil(m.bottom-a.top+24)}})()");
      await fs.writeFile(path.join(work,'studio-account-menu-preview.png'),(await captureStudioPage(clip)).toPNG());
    }
    await evaluate("document.querySelector('#account-menu').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}))");
    assert.equal(await evaluate('document.activeElement.id'),'cloud-sign-out');
    await evaluate("document.querySelector('#account-menu').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");
    await waitFor(state=>!state.accountMenuOpen,'Escape schließt das Kontomenü');
    assert.equal(await evaluate('document.activeElement.id'),'account-chip');
    await evaluate("document.querySelector('#account-chip').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true})); document.querySelector('#account-settings-open').click()");
    await waitFor(state=>state.accountDialogOpen&&!state.accountMenuOpen,'Kontoeinstellungen öffnen sich über das Initialenmenü');
    assert.equal(await evaluate("document.querySelector('#settings-dialog').open"),false);
    assert.equal(await evaluate("document.querySelector('#account-dialog').contains(document.querySelector('#cloud-name-form'))&&!document.querySelector('#cloud-name-form').hidden&&!document.querySelector('#cloud-password-reset').hidden"),true);
    assert.equal(await evaluate("document.querySelector('#cloud-email').value"),'studio@example.test');
    win.webContents.invalidate(); await delay(120);
    await fs.writeFile(path.join(work,`studio-account-settings-${mode}.png`),(await captureStudioPage()).toPNG());
    await evaluate("document.querySelector('#account-close').click()");
  }
  await evaluate("qa.accountIdentity={displayName:'',email:'yves@example.test'}; qa.refreshAccount()");
  assert.equal((await snapshot()).accountInitials,'YV','auch ein Konto ohne vollständigen Namen besitzt ein erreichbares Kontomenü');
  assert.equal(await evaluate("document.querySelector('#account-chip').disabled"),false);
  await evaluate("document.querySelector('#account-chip').click(); document.querySelector('#account-settings-open').click(); document.querySelector('#cloud-first-name').value='Yves'; document.querySelector('#cloud-last-name').value='Berlin'; document.querySelector('#cloud-name-form').requestSubmit()");
  await waitFor(state=>state.accountInitials==='YB','gespeicherter Name aktualisiert die Initialen');
  await waitFor(state=>!state.accountBusy,'Kontoname ist gespeichert');
  await evaluate("document.querySelector('#account-close').click(); qa.accountIdentity=undefined; qa.refreshAccount()");
}

// Abmelden mit Bestätigung, Fehlern und anschließender Anmeldung eines anderen DJs.
async function checkSignOutAndSignIn(ctx) {
  const { win, evaluate, snapshot, waitFor, waitForShow, delay, work, captureStudioPage } = ctx;
  await evaluate("qa.closeMicrophone(); qa.setBroadcastState('live'); document.querySelector('#account-chip').click(); document.querySelector('#cloud-sign-out').click()");
  await waitFor(state=>state.confirmationOpen,'Abmelden während einer Sendung fragt vor dem Trennen nach');
  await evaluate("document.querySelector('#confirmation-cancel').click()");
  await waitFor(state=>!state.accountBusy,'Abmelden wurde abgebrochen');
  assert.equal(await evaluate('qa.signOutCalls||0'),0,'Abbrechen beendet keine Sitzung');
  await evaluate("qa.setBroadcastState('offline'); qa.failSignOut=true; document.querySelector('#account-chip').click(); document.querySelector('#cloud-sign-out').click()");
  await waitFor(state=>state.accountDialogOpen,'ein Abmeldefehler wird im sichtbaren Kontobereich angezeigt');
  await waitFor(state=>state.accountStatus.includes('Isolierte Abmeldung fehlgeschlagen')&&!state.accountBusy,'fehlgeschlagene Abmeldung bleibt sichtbar');
  assert.equal((await snapshot()).authVisible,false);
  await evaluate("document.querySelector('#account-close').click(); qa.failSignOut=false; qa.failCloudSave=true; document.querySelector('#account-chip').click(); document.querySelector('#cloud-sign-out').click()");
  await waitFor(state=>state.authVisible && state.appHidden,'Abmelden sperrt die Oberfläche auch bei fehlgeschlagener Cloud-Sicherung');
  assert.match((await snapshot()).authStatus,/Cloud nicht erreichbar/);
  assert.equal((await snapshot()).queue.length,0);
  assert.ok(Object.values((await snapshot()).decks).every(deck=>!deck.trackId&&!deck.playing),'nach dem Abmelden bleibt kein altes Deck geladen');
  assert.equal(await evaluate("document.querySelector('#account-chip').disabled"),true);
  await evaluate("qa.failCloudSave=false; document.querySelector('#auth-gate-email').value='studio@example.test'; document.querySelector('#auth-gate-password-reset').click()");
  await waitFor(state=>/E-Mail zum Zurücksetzen angefordert/.test(state.authStatus),'Passwort-Zurücksetzen meldet die simulierte Anforderung');
  assert.equal(await evaluate("qa.passwordResetCalls"),1);
  await evaluate("qa.rejectSignIn=true; document.querySelector('#auth-gate-password').value='synthetisches-testpasswort'; document.querySelector('#auth-gate-form').requestSubmit()");
  await waitFor(state=>/Test-Anmeldung abgelehnt/.test(state.authStatus),'Anmeldefehler bleibt sichtbar');
  assert.equal((await snapshot()).appHidden,true);
  await evaluate("qa.rejectSignIn=false; qa.accountIdentity={uid:'second-dj',email:'zweiter@example.test',displayName:'Zweiter DJ'}; qa.holdMicrophonePrepare=true; qa.failMicrophonePrepare=true; qa.cloudProfile={preferences:{theme:'blue',mode:'dark',crossfadeSeconds:3},queueRestored:false,unmatchedQueueCount:0}; qa.commands=[]; document.querySelector('#auth-gate-email').value='zweiter@example.test'; document.querySelector('#auth-gate-form').requestSubmit()");
  await waitFor(state=>!state.authVisible && !state.appHidden,'erneute Anmeldung stellt die Oberfläche wieder bereit');
  await waitFor(state=>state.microphonePreparationPending, 'Mikrofonvorbereitung läuft unabhängig von der Anmeldung');
  assert.equal(await evaluate("qa.commands.some(command=>command.action==='microphone-hotkey')"),false);
  await evaluate("qa.releaseMicrophonePrepare(); qa.holdMicrophonePrepare=false");
  await waitFor(state=>/Mikrofon konnte nicht gestartet/.test(state.microphone),'Gerätefehler erscheint im Mikrofonbereich');
  assert.equal((await snapshot()).authVisible,false,'Gerätefehler führt nicht zurück zur Anmeldung');
  assert.equal(await evaluate("qa.commands.some(command=>command.action==='microphone-hotkey')"),true,'Hotkey wird auch nach fehlgeschlagener Mikrofonvorbereitung eingerichtet');
  await evaluate("qa.failMicrophonePrepare=false; qa.restoreMicrophone()");
  assert.doesNotMatch((await snapshot()).microphone,/konnte nicht gestartet/,'erfolgreiche Gerätevorbereitung entfernt den Fehler');
  assert.equal(await evaluate("document.querySelector('#auth-gate-password').value"),'','Passwortfeld wird nach erfolgreicher Anmeldung geleert');
  assert.equal((await snapshot()).accountInitials,'ZD');
  assert.equal(await evaluate("document.querySelector('#account-menu-email').textContent"),'zweiter@example.test','das Kontomenü zeigt nach dem Wechsel den neuen DJ');
  assert.deepEqual((await snapshot()).errors,[]);
}

module.exports = { checkAccountMenu, checkSignOutAndSignIn };
