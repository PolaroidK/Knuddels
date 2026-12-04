"use strict";
// Anmeldesperre beim Start: Profil- und Bibliotheksabruf, Profilfehler und erneuter Versuch.
// Läuft im Hauptprozess der isolierten Studio-Simulation; ctx stammt aus studio-preview-session.cjs.
const assert = require("node:assert/strict");

// Die Oberfläche bleibt bis zur erfolgreichen Anmeldung samt Profil gesperrt.
async function checkStartupGate(ctx) {
  const { win, evaluate, snapshot, waitFor, waitForShow, delay, work, captureStudioPage } = ctx;
  const assertAuthenticationLocked = async () => {
    assert.deepEqual(await evaluate(`(() => {
      const shell=document.querySelector('#app-shell');
      document.querySelector('#broadcast-button').focus();
      window.scrollTo(0,document.documentElement.scrollHeight);
      document.dispatchEvent(new KeyboardEvent('keydown',{key:'F1',bubbles:true}));
      return {hidden:shell.hidden,inert:shell.inert,rects:shell.getClientRects().length,
        focusInside:shell.contains(document.activeElement),dialogs:shell.querySelectorAll('dialog[open]').length,
        microphoneStarted:qa.commands.some(command=>command.action==='microphone-prepare')};
    })()`), {hidden:true,inert:true,rects:0,focusInside:false,dialogs:0,microphoneStarted:false});
    for(let i=0;i<5;i++) {
      win.webContents.sendInputEvent({type:'keyDown',keyCode:'Tab'});
      win.webContents.sendInputEvent({type:'keyUp',keyCode:'Tab'});
    }
    assert.equal(await evaluate("document.querySelector('#app-shell').contains(document.activeElement)"),false);
  };
  await assertAuthenticationLocked();
  await evaluate('qa.holdInitialLibrary=true;qa.releaseInitialAuthentication()');
  await waitFor(()=>evaluate('Boolean(qa.releaseInitialProfile)'), 'Profilabruf beginnt');
  assert.equal(await evaluate('Boolean(qa.releaseInitialLibrary)'), true, 'Profil und Bibliothek laden gleichzeitig');
  await assertAuthenticationLocked();
  await evaluate('qa.releaseInitialProfile()');
  await waitFor(state=>state.authStatus.includes('Testprofil'), 'Profilfehler bleibt erreichbar');
  await assertAuthenticationLocked();
  assert.equal(await evaluate("document.querySelector('#auth-gate-retry').hidden"),false);
  await evaluate("qa.initialProfileFailure=false;qa.cloudProfile={preferences:{theme:document.documentElement.dataset.theme,mode:document.documentElement.dataset.mode,crossfadeSeconds:3,crossfadeEnabled:true},queue:[],queueRestored:true,unmatchedQueueCount:0};document.querySelector('#auth-gate-retry').click()");
  // Die Oberfläche öffnet nach dem Kontoprofil; das Einlesen der Bibliothek läuft im Hintergrund weiter.
  await waitFor(() => evaluate("document.querySelector('#auth-gate').hidden"), 'Studio öffnet ohne Warten auf die Bibliothek');
  assert.deepEqual(await evaluate("({ shell: document.querySelector('#app-shell').hidden, queue: queueReady, status: document.querySelector('#library-status').textContent.trim() })"),
    { shell: false, queue: false, status: 'Bibliothek wird eingelesen …' });
  await evaluate('qa.holdInitialLibrary=false;qa.cloudProfile=null;qa.releaseInitialLibrary()');
  const readyDeadline = Date.now() + 6000;
  while (!await evaluate("qa.ready()")) {
    if (Date.now() > readyDeadline) throw new Error("Der Studiotest wurde nicht bereit.");
    await delay(20);
  }
}

module.exports = { checkStartupGate };
