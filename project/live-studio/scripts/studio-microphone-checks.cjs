"use strict";
// Mikrofon: Geräteauswahl, Reiter, Sprechtastenerfassung und Fehleranzeige.
// Läuft im Hauptprozess der isolierten Studio-Simulation; ctx stammt aus studio-preview-session.cjs.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");

// Windows-Standardmikrofon, Reiterwechsel und Chromium-Tastenerfassung.
async function checkMicrophoneSettings(ctx) {
  const { win, evaluate, snapshot, waitFor, waitForShow, delay, work, captureStudioPage } = ctx;
  await evaluate("document.querySelector('#settings-dialog').close(); qa.useSystemDefault = true; qa.openMicrophone()");
  assert.equal((await evaluate("qa.microphoneSnapshot()")).device, 'system-default');
  assert.match((await evaluate("qa.microphoneSnapshot()")).deviceLabel, /Windows-Standardmikrofon/);
  assert.equal((await evaluate("qa.microphoneSnapshot()")).selected, 'device');
  assert.equal((await evaluate("qa.microphoneSnapshot()")).visiblePanels, 1);
  assert.equal((await evaluate("qa.microphoneSnapshot()")).scrollRequired, false);
  await delay(100);
  await fs.writeFile(path.join(work, 'studio-microphone-device.png'), (await captureStudioPage()).toPNG());
  await evaluate("document.querySelector('#microphone-volume').value = '125'; qa.selectMicrophoneTab('sound')");
  assert.equal((await evaluate("qa.microphoneSnapshot()")).selected, 'sound');
  assert.equal((await evaluate("qa.microphoneSnapshot()")).volume, '125', "Reiterwechsel erhält ausstehende Mikrofonänderungen");
  await evaluate("qa.selectMicrophoneTab('talk'); document.querySelector('#microphone-hotkey-record').click()");
  assert.equal((await evaluate("qa.microphoneSnapshot()")).hotkeyRecording, 'true');
  await delay(100);
  await fs.writeFile(path.join(work, 'studio-microphone-talk.png'), (await captureStudioPage()).toPNG());
  await evaluate("qa.selectMicrophoneTab('device')");
  assert.equal((await evaluate("qa.microphoneSnapshot()")).hotkeyRecording, 'false', "eine verborgene Hotkey-Aufnahme bleibt nicht aktiv");
  await evaluate("qa.selectMicrophoneTab('talk')");
  win.webContents.debugger.attach('1.3');
  try {
    const hotkeys = [...require('../tests/microphone-hotkeys.json'), ...[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(key => ({ key, code:'Key'+key, keyCode:key.charCodeAt(0), hotkey:key }))];
    for (const event of hotkeys) {
      await evaluate("document.querySelector('#microphone-hotkey-record').click()");
      const modifiers = (event.altKey ? 1 : 0) | (event.ctrlKey ? 2 : 0) | (event.metaKey ? 4 : 0) | (event.shiftKey ? 8 : 0);
      for (const type of ['rawKeyDown','keyUp']) await win.webContents.debugger.sendCommand('Input.dispatchKeyEvent', {
        type, key:event.key, code:event.code, windowsVirtualKeyCode:event.keyCode, nativeVirtualKeyCode:event.nativeKey || event.keyCode, modifiers,
      });
      assert.equal(await evaluate("document.querySelector('#microphone-hotkey-value').textContent"), require('../src/microphone-hotkey').formatHotkey(event.hotkey), 'Chromium erfasst '+event.code);
      assert.equal(await evaluate("document.querySelector('#settings-dialog').open"), true, 'Escape belegt die Sprechtaste und schließt den Dialog nicht');
      assert.equal((await evaluate("qa.microphoneSnapshot()")).hotkeyRecording, 'false');
    }
  } finally { win.webContents.debugger.detach(); }
  await evaluate("document.querySelector('#microphone-settings-form').requestSubmit()");
  assert.equal(await evaluate("qa.savedMicrophone.hotkey"),'Z','die Oberfläche speichert den einzelnen Buchstaben');
  await evaluate("delete qa.savedMicrophone");
}

// Ein Mikrofonfehler bleibt über Statusmeldungen und Einstellungen lesbar.
async function checkMicrophoneError(ctx) {
  const { win, evaluate, snapshot, waitFor, waitForShow, delay, work, captureStudioPage } = ctx;
  await evaluate("qa.failMicrophone = true; qa.talk(true)");
  await evaluate("qa.talk(false); for (let i = 0; i < 20; i++) qa.tick()");
  assert.equal((await snapshot()).microphone, "Testfehler beim Mikrofonstart.");
  await evaluate("qa.openMicrophone()");
  assert.equal((await snapshot()).settings, "Testfehler beim Mikrofonstart.", "letzter Fehler bleibt beim Öffnen der Einstellungen lesbar");
  await fs.writeFile(path.join(work, "studio-microphone-error.png"), (await captureStudioPage()).toPNG());
  await evaluate("qa.failMicrophone = false; qa.talk(true)");
  assert.doesNotMatch((await snapshot()).microphone, /Testfehler/);
  await evaluate("qa.talk(false)");
  assert.deepEqual((await snapshot()).errors, []);
}

module.exports = { checkMicrophoneSettings, checkMicrophoneError };
