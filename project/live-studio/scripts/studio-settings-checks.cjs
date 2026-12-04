"use strict";
// Einstellungsdialog: SPCast-Zugang, Reiter, Passwortanzeige und verspätete Antworten.
// Läuft im Hauptprozess der isolierten Studio-Simulation; ctx stammt aus studio-preview-session.cjs.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");

// Erststart des Moderatorenzugangs ohne gespeicherte Zugangsdaten.
async function checkServerSetup(ctx) {
  const { win, evaluate, snapshot, waitFor, waitForShow, delay, work, captureStudioPage } = ctx;
  await evaluate("qa.openServerSetup()");
  const serverSetup = await evaluate("qa.serverSnapshot()");
  assert.equal(serverSetup.username, '', "SPCast liefert keinen Benutzernamen mit");
  assert.equal(serverSetup.host, 'mischwerk.spcast.eu');
  assert.equal(serverSetup.mount, '');
  assert.equal(serverSetup.moderatorId, '');
  assert.equal(serverSetup.moderatorIdVisible, true);
  assert.equal(serverSetup.connectionHidden, true);
  assert.equal(serverSetup.fieldsHidden, false, "beim Erststart erscheinen die persönlichen Zugangsfelder");
  assert.equal(serverSetup.passwordRequired, true);
  assert.equal(serverSetup.valid, false);
  assert.equal(serverSetup.startDisabled, true);
  assert.match(serverSetup.status, /Moderatorenzugang/);
  await evaluate("qa.saveTestAccess()");
  assert.equal(await evaluate("qa.serverSaveCalls || 0"), 0, "ohne Moderator-ID wird der Zugang nicht gespeichert");
  await evaluate("qa.setModeratorId('1')");
  assert.equal((await evaluate("qa.serverSnapshot()")).mount, '/dj01');
  await evaluate("qa.setModeratorId('2')");
  assert.equal((await evaluate("qa.serverSnapshot()")).mount, '/dj02');
  await evaluate("qa.setModeratorId('17')");
  assert.match((await evaluate("qa.serverSnapshot()")).mountPreview, /\/dj17/);
  await evaluate("qa.togglePassword()");
  assert.equal((await evaluate("qa.passwordSnapshot()")).visible, true, "das Auge zeigt ein gerade eingegebenes Passwort");
  assert.equal((await evaluate("qa.passwordSnapshot()")).revealCalls, 0, "für bereits eingegebenen Text wird kein gespeichertes Passwort abgerufen");
  await evaluate("qa.togglePassword()");
  assert.equal((await evaluate("qa.passwordSnapshot()")).visible, false);
}

// Speichern, Bearbeiten und Passwortanzeige des Zugangs sowie Reiterbedienung.
async function checkSavedServerAccess(ctx) {
  const { win, evaluate, snapshot, waitFor, waitForShow, delay, work, captureStudioPage } = ctx;
  await evaluate("qa.selectSettingsTab('server');document.querySelector('#settings-dialog').showModal()");
  assert.equal((await evaluate("qa.tabsSnapshot()")).scrollRequired, false, "der Server-Reiter passt ohne die anderen Bereiche ins Prüffenster");
  await delay(150);
  await fs.writeFile(path.join(work, "studio-spcast-setup.png"), (await captureStudioPage()).toPNG());
  await evaluate("qa.saveTestAccess()");
  const saveDeadline = Date.now() + 3000;
  while (!(await evaluate("qa.serverSnapshot()")).fieldsHidden) {
    if (Date.now() > saveDeadline) throw new Error('Moderatorenzugang wurde nicht gespeichert.');
    await delay(20);
  }
  const savedAccess = await evaluate("qa.serverSnapshot()");
  assert.equal(savedAccess.username, 'moderator-test');
  assert.equal(savedAccess.moderatorId, '17');
  assert.equal(savedAccess.mount, '/dj17');
  assert.equal(savedAccess.passwordEmpty, true, "das Passwortfeld wird nach dem Speichern geleert");
  assert.equal(savedAccess.startDisabled, false);
  assert.doesNotMatch(savedAccess.hint, /Installer-Passwort/);
  await evaluate("qa.editTestAccess(); qa.toggleTestConnection()");
  assert.equal((await evaluate("qa.serverSnapshot()")).moderatorId, '17', "die ID wird beim Bearbeiten wiederhergestellt");
  assert.equal((await evaluate("qa.serverSnapshot()")).connectionHidden, false, "abweichende Moderator-Verbindungsdaten bleiben einstellbar");
  assert.equal((await evaluate("qa.serverSnapshot()")).passwordRequired, false, "ein gespeichertes Passwort darf beim Bearbeiten leer bleiben");
  await evaluate("qa.togglePassword()");
  const revealDeadline = Date.now() + 3000;
  while (!(await evaluate("qa.passwordSnapshot()")).visible) {
    if (Date.now() > revealDeadline) throw new Error('Gespeichertes Testpasswort wurde nicht sichtbar.');
    await delay(10);
  }
  assert.equal((await evaluate("qa.passwordSnapshot()")).matchesSaved, true);
  assert.equal((await evaluate("qa.passwordSnapshot()")).pressed, 'true');
  assert.equal((await evaluate("qa.passwordSnapshot()")).label, 'Passwort verbergen');
  await evaluate("qa.selectSettingsTab('appearance')");
  assert.equal((await evaluate("qa.passwordSnapshot()")).visible, false);
  assert.equal((await evaluate("qa.passwordSnapshot()")).empty, true, "ein angezeigtes gespeichertes Passwort wird beim Reiterwechsel entfernt");
  assert.deepEqual((await evaluate("qa.tabsSnapshot()")).visiblePanels, ['settings-panel-appearance']);
  assert.equal((await evaluate("qa.tabsSnapshot()")).scrollRequired, false);
  await delay(100);
  await fs.writeFile(path.join(work, 'studio-settings-appearance.png'), (await captureStudioPage()).toPNG());
  await evaluate("document.querySelector('#settings-tab-appearance').dispatchEvent(new KeyboardEvent('keydown', {key:'ArrowRight',bubbles:true}))");
  assert.equal((await evaluate("qa.tabsSnapshot()")).selected, 'server');
  assert.equal((await evaluate("qa.tabsSnapshot()")).selectedCount, 1);
  assert.equal(await evaluate("document.querySelector('#settings-tab-account')"),null,'Kontodaten stehen ausschließlich im eigenen Kontobereich');
  await evaluate("document.querySelector('#settings-close').click()");
}

// Ein verspätet geliefertes Passwort erscheint nach dem Schließen nicht erneut.
async function checkLatePasswordResponse(ctx) {
  const { win, evaluate, snapshot, waitFor, waitForShow, delay, work, captureStudioPage } = ctx;
  await evaluate("qa.setMode('dark'); document.querySelector('#theme-settings').click(); qa.selectSettingsTab('server'); qa.deferReveal = true; qa.togglePassword()");
  assert.equal(await evaluate("typeof qa.releaseReveal"), 'function');
  await evaluate("qa.finishServerSetup()");
  await evaluate("qa.releaseReveal(); qa.deferReveal = false");
  await delay(30);
  assert.equal((await evaluate("qa.passwordSnapshot()")).empty, true, "ein verspätetes Passwort erscheint nach dem Schließen nicht erneut");
  assert.equal((await evaluate("qa.passwordSnapshot()")).visible, false);
}

module.exports = { checkServerSetup, checkSavedServerAccess, checkLatePasswordResponse };
