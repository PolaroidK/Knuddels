import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, basename } from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { root, distributionEntries, distributionPath } from '../build.mjs';
import { recycleBuild } from './recycle-build.mjs';
import { checkCaseAnalysisInBrowser } from './test-case-analysis-browser.mjs';
import { checkAdmincallWorkflow } from './test-admincall-workflow-browser.mjs';
import { checkEmsInterface } from './test-ems-interface-browser.mjs';
import { checkPhotoWorkflow } from './test-photo-workflow-browser.mjs';
import { checkDocumentation } from './test-documentation-browser.mjs';
import { checkAdmincallPreservation } from './test-admincall-preservation-browser.mjs';
import { checkNativeLayout } from './test-native-layout-browser.mjs';
import { checkForum } from './test-forum-browser.mjs';
import { checkDataSafety } from './test-data-safety-browser.mjs';
import { checkReportQuotes } from './test-report-quotes-browser.mjs';

const capturePreview = process.argv.includes('--capture-preview');
const photoOnly = process.argv.includes('--photo-only');
const docsOnly = process.argv.includes('--docs-only');
const nativeOnly = process.argv.includes('--native-layout-only');
const forumOnly = process.argv.includes('--forum-only');
if (process.argv.slice(2).some(value => !['--capture-preview', '--photo-only', '--docs-only', '--native-layout-only', '--forum-only'].includes(value)) || [capturePreview, photoOnly, docsOnly, nativeOnly, forumOnly].filter(Boolean).length > 1) throw new Error('Aufruf: node project/tools/test-browser.mjs [--capture-preview | --photo-only | --docs-only | --native-layout-only | --forum-only]');
const require = createRequire(import.meta.url);
const jquery = require.resolve('jquery/dist/jquery.min.js');
const jqueryui = require.resolve('jquery-ui-dist/jquery-ui.min.js');
const css = readFileSync(require.resolve('jquery-ui-dist/jquery-ui.min.css'), 'utf8');
// Testbilder und Laufergebnisse liegen nur vorübergehend im Tempverzeichnis des Systems.
const temporary = realpathSync(tmpdir());
const output = join(temporary, 'browser-scripts-tests', nativeOnly ? 'native' : forumOnly ? 'forum' : docsOnly ? 'docs' : photoOnly ? 'photo' : 'full');
if (existsSync(output)) recycleBuild(output, temporary);
mkdirSync(output, { recursive: true });
const passed = [], pageErrors = [], consoles = [];
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const contexts = [];
const fakeImage = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aRZsAAAAASUVORK5CYII=', 'base64');
const shell = content => `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Künstliche BrowserScripts-Prüfung</title><style></style></head><body>
<div id="header"><h1>Knuddels.de - Meldesystem - Meldung 4242</h1></div>
<div>Du bist eingeloggt als: <b>PrüfAdmin</b></div><div id="navigation"><a href="ac_overview.pl">Übersicht</a></div>
<div id="main"><div id="content">${content}</div></div><div id="footer">Künstliche Prüfung</div></body></html>`;

async function fixture(file, url, html, options = {}) {
  const script = readFileSync(distributionPath(file), 'utf8');
  const name = script.match(/^\/\/ @name\s+(.+)$/m)[1].trim();
  const version = script.match(/^\/\/ @version\s+(\S+)/m)[1];
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  contexts.push(context);
  const requests = [];
  await context.route('**/*', async route => {
    const request = route.request(), target = request.url(); requests.push({ url: target, method: request.method() });
    if (request.isNavigationRequest()) return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
    if (options.resourceRoute && await options.resourceRoute(route)) return;
    if (options.photoRoute && await options.photoRoute(route)) return;
    if (/ai_detection/.test(target)) return route.fulfill({ status: options.photoFail ? 503 : 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(options.photoFail ? { error: 'Künstlicher Dienstausfall' } : { data: { classes: [{ class: 'ai_generated', score: 0.83 }] } }) });
    // Der externe Seitenkopf wird durch eine dunkle künstliche Fläche vertreten.
    if (target.includes('exec-6417f36c-f8dd-4ed0-9ef8-a5b5cc9d2a86.png')) return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="245"><rect width="100%" height="100%" fill="#27243f"/></svg>' });
    if (/\.(?:png|jpg)(?:\?|$)/i.test(target)) {
      const icon = join(require.resolve('jquery-ui-dist/package.json'), '..', 'images', basename(new URL(target).pathname));
      return route.fulfill({ contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: existsSync(icon) ? readFileSync(icon) : fakeImage });
    }
    return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', headers: { 'access-control-allow-origin': '*' }, body: options.response ?? '<div id="content"></div>' });
  });
  await context.addInitScript(({ name, version, css, response, responses, initialStorage, legacyWarns, now, earlyScript, measureForum }) => {
    if (measureForum) {
      const nativeStyle = window.getComputedStyle;
      window.__forumNativeStyle = nativeStyle;
      window.__forumPerformance = { reads: 0, ready: null, samples: [] };
      window.getComputedStyle = (...args) => { window.__forumPerformance.reads++; return nativeStyle(...args); };
      const ready = new MutationObserver(() => {
        if (document.querySelector('.pf-shell') && !document.documentElement.hasAttribute('data-pf-loading')) {
          window.__forumPerformance.ready = performance.now(); ready.disconnect();
        }
      });
      ready.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-pf-loading'] });
      setTimeout(() => window.__forumPerformance.samples.push({ at: performance.now(), state: document.readyState,
        visibility: nativeStyle(document.body).visibility, shell: !!document.querySelector('.pf-shell') }), 2200);
    }
    if (now) {
      const RealDate = Date;
      window.Date = class extends RealDate { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return new RealDate(now).getTime(); } };
    }
    const values = JSON.parse(sessionStorage.getItem('__testManagerStorage') || '{}');
    Object.assign(values, initialStorage || {});
    window.GM_getValue = (key, fallback) => values[key] ?? fallback;
    window.GM_setValue = (key, value) => { values[key] = value; sessionStorage.setItem('__testManagerStorage', JSON.stringify(values)); };
    window.__managerValues = values;
    if(legacyWarns && !sessionStorage.getItem('__legacySeeded')) {
      localStorage.setItem('warnTexts', JSON.stringify(legacyWarns));
      sessionStorage.setItem('__legacySeeded', '1');
    }
    window.GM_info = { script: { name, version } };
    window.GM_getResourceText = () => css;
    window.__gmRequests = [];
    window.__gmMaximum = 0; window.__gmActive = 0; window.__gmAborted = 0;
    window.__copied = [];
    window.GM_xmlhttpRequest = options => {
      window.__gmRequests.push(options.url);
      const target = new URL(options.url, location.href);
      const key = /ac_search\.pl$/.test(target.pathname)
        ? 'search:' + (target.searchParams.has('involvednick') ? 'own' : 'email') + ':' + (target.searchParams.get('page') || 0)
        : 'case:' + target.searchParams.get('id');
      const answer = responses?.[key];
      window.__gmActive++; window.__gmMaximum = Math.max(window.__gmMaximum, window.__gmActive);
      let finished = false;
      const timer = setTimeout(() => {
        if (finished) return; finished = true; window.__gmActive--;
        if (answer?.error) options.onerror?.();
        else options.onload?.({ status: answer?.status ?? 200, responseText: answer?.body ?? response ?? '<div id="content"></div>' });
      }, answer?.delay ?? 0);
      return { abort() { if (finished) return; finished = true; clearTimeout(timer); window.__gmActive--; window.__gmAborted++; options.onabort?.(); } };
    };
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => window.__copied.push(text) } });
    if (earlyScript) new Function(earlyScript)();
  }, { name, version, css, response: options.response, responses: options.responses, initialStorage: options.initialStorage, legacyWarns: options.legacyWarns, now: options.now, earlyScript: options.documentStart ? script : null, measureForum: options.measureForum });
  const page = await context.newPage();
  page.on('pageerror', error => pageErrors.push(file + ': ' + error.message));
  page.on('console', message => {
    if (message.type() === 'error' || /(?:ReferenceError|TypeError|SyntaxError)/.test(message.text())) consoles.push(file + ': ' + message.text());
  });
  async function inject() {
    await page.addScriptTag({ path: jquery });
    if (file === 'extended_admincall.js') await page.addScriptTag({ path: jqueryui });
    // Userscript-Manager führen jede Instanz in einem eigenen Funktionsbereich aus.
    await page.addScriptTag({ content: '(function () {\n' + script + '\n})();' });
  }
  if (options.cpuRate) {
    const session = await context.newCDPSession(page);
    await session.send('Emulation.setCPUThrottlingRate', { rate: options.cpuRate });
  }
  await page.goto(url, { waitUntil: options.waitUntil || 'load' });
  if (!options.nativeOnly && !options.documentStart) await inject();
  return { page, context, requests, inject };
}

try {
  if (!photoOnly && !docsOnly && !nativeOnly && !forumOnly) {
  const settings = await fixture('extended_admincall.js', 'https://fixture.knuddels.de/ac/ac_overview.pl?settings=1', shell(''));
  await settings.page.waitForSelector('.settingsPage');
  assert.equal(await settings.page.locator('#footer').innerText(), 'Künstliche Prüfung - Polaroid Extended Admincall '
    + distributionEntries.find(entry => entry.name === 'extended_admincall.js').version);
  const before = settings.requests.length;
  await settings.page.locator('#changelog').click();
  await settings.page.waitForSelector('.changelog .changelog-content');
  assert.match(await settings.page.locator('.changelog').innerText(), /BrowserScripts – Version 1\.0/);
  assert(!/Version 1\.[12]\b/.test(await settings.page.locator('.changelog').innerText()), 'Die Versionsübersicht beschreibt ausschließlich den gemeinsamen Stand 1.0.');
  assert.match(await settings.page.locator('.changelog').innerText(), /500 Zeichen/);
  assert.match(await settings.page.locator('.changelog').innerText(), /Kommentarentwürfe/);
  await settings.page.waitForTimeout(150);
  assert.equal(settings.requests.length, before, 'Versionsanzeige erzeugt keinen Netzabruf.');
  assert(!settings.requests.some(request => /github|changelog/i.test(request.url)), 'Kein öffentlicher Changelog-Abruf.');
  passed.push('Vollständiger Admincall startet mit jQuery UI, zeigt Einstellungen und den eingebetteten Changelog ohne Netzwerkabruf.');
  await settings.page.screenshot({ path: join(output, 'admincall-local-changelog.png'), fullPage: true });

  const standard = JSON.parse(readFileSync(join(root, 'project/src/Warntexts_default.json'), 'utf8'));
  const texts = await fixture('extended_admincall.js', 'https://fixture.knuddels.de/ac/ac_overview.pl?settings=1', shell(''), {
    legacyWarns: { aetWarns: [{ id: 'alt', title: 'Alte persönliche AE-Vorlage', text: 'Alter Text', comment: 'Alter Kommentar' }], commonWarns: [] }
  });
  const readTexts = () => texts.page.evaluate(() => JSON.parse(GM_getValue('admincall.settings.warnTexts')));
  assert.deepEqual(await readTexts(), standard, 'Alter Website-Speicher wird vollständig auf den eigenen Standard umgestellt.');
  assert.equal(await texts.page.evaluate(() => localStorage.getItem('warnTexts')), null);
  await texts.page.locator('label[for="tab-3"]').click();
  assert.equal(await texts.page.locator('#aetWarnDiv tr').count(), 21);
  const topic = texts.page.locator('#aetWarnDiv tr').nth(5);
  assert.match(await topic.innerText(), /Ableismus/);
  await topic.locator('button[title="Bearbeiten"]').click();
  const personalMessage = 'Hallo {user},##Eigene Nachricht °E° \\_ #\nAbsatz <b>wörtlich</b>';
  const personalComment = 'Eigene ausführliche Sanktion\n\nZweiter Absatz';
  await topic.getByRole('textbox', { name: 'Verwarnungsnachricht', exact: true }).fill(personalMessage);
  await topic.getByRole('textbox', { name: 'Meldekommentar / Sanktion', exact: true }).fill(personalComment);
  await topic.getByRole('button', { name: 'Übernehmen', exact: true }).click();
  let current = await readTexts();
  assert.equal(current.aetWarns[4].text, personalMessage);
  assert.equal(current.aetWarns[4].comment, personalComment);
  assert.equal(current.aetWarns[4].summary, 'Ableismus');
  await texts.page.locator('#warningSettings > details > summary').click();
  const personalCaseTemplate = standard.caseTemplate + '\nEigener Hinweis';
  await texts.page.locator('#aeCaseTemplate').fill(personalCaseTemplate);
  await texts.page.locator('#saveAeCaseTemplate').click();
  current = await readTexts();
  assert.equal(current.caseTemplate, personalCaseTemplate);
  await texts.page.reload(); await texts.inject();
  assert.deepEqual(await readTexts(), current, 'Persönliche Bearbeitungen bleiben nach Neustart erhalten.');
  await texts.page.locator('label[for="tab-3"]').click();
  await texts.page.locator('#warnImport').setInputFiles({ name: 'alter-export.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ aetWarns: [] })) });
  await texts.page.waitForFunction(() => Array.from(document.querySelectorAll('.modern-toast')).some(element => element.textContent.includes('Es wurde nichts importiert.')));
  assert.deepEqual(await readTexts(), current, 'Abgewiesener Altimport verändert keine Vorlage.');
  await texts.page.locator('#settingImport').setInputFiles({ name: 'alte-einstellungen.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ currentStyle: 'Light', warnTextCollection: { aetWarns: [] } })) });
  await texts.page.waitForTimeout(100);
  assert.deepEqual(await readTexts(), current, 'Auch ein alter vollständiger Einstellungsexport bringt keine Alttexte zurück.');
  assert.notEqual(await texts.page.evaluate(() => GM_getValue('admincall.settings.reportStyle')), 'Light', 'Ungültiger Gesamtimport ändert auch die übrigen Einstellungen nicht.');
  current.aetWarns[4].summary = 'Eigene Benennung';
  await texts.page.locator('#warnImport').setInputFiles({ name: 'neuer-export.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(current)) });
  await texts.page.waitForFunction(() => JSON.parse(GM_getValue('admincall.settings.warnTexts')).aetWarns[4].summary === 'Eigene Benennung');
  const downloadEvent = texts.page.waitForEvent('download');
  await texts.page.locator('#warnExport').click();
  const download = await downloadEvent;
  assert.deepEqual(JSON.parse(readFileSync(await download.path(), 'utf8')), current, 'Export enthält stabile Zuordnung und unveränderte Textwerte.');
  const textRequests = texts.requests.length;
  await texts.page.locator('#warnImportDefault').click();
  assert.deepEqual(await readTexts(), standard);
  assert.equal(texts.requests.length, textRequests, 'Standard laden löst keinen Netzabruf aus.');
  await texts.page.setViewportSize({ width: 390, height: 900 });
  await texts.page.reload(); await texts.inject();
  await texts.page.locator('label[for="tab-3"]').click();
  await texts.page.screenshot({ path: join(output, 'admincall-textstandard-schmal.png'), fullPage: true });
  assert(await texts.page.locator('#warningSettings').evaluate(element => element.scrollWidth <= element.clientWidth + 1), 'Vorlageneinstellungen passen auch in eine schmale Ansicht.');
  assert(await texts.page.locator('.settingsPage').evaluate(element => element.getBoundingClientRect().right <= innerWidth + 1), 'Einstellungen liegen innerhalb des Sichtbereichs.');
  await texts.page.evaluate(() => GM_setValue('admincall.settings.reportStyle', 'Light'));
  await texts.page.reload(); await texts.inject();
  await texts.page.locator('label[for="tab-3"]').click();
  await texts.page.locator('#commonWarnDiv button[title="Bearbeiten"]').first().focus();
  await texts.page.keyboard.press('Enter');
  await texts.page.locator('#commonWarnDiv').getByRole('textbox', { name: 'Verwarnungsnachricht', exact: true }).focus();
  assert(await texts.page.locator('#commonWarnDiv').getByRole('textbox', { name: 'Verwarnungsnachricht', exact: true }).evaluate(element => element === document.activeElement && element.clientWidth > 100));
  await texts.page.locator('#commonWarnDiv').getByRole('button', { name: 'Abbrechen', exact: true }).click();
  await texts.page.screenshot({ path: join(output, 'admincall-textstandard-hell.png'), fullPage: true });
  passed.push('Textstandard: Altstand migriert, getrennte Nachrichten/Sanktionen bearbeitet, Neustart erhalten, Altimport abgewiesen, neuer Import/Export und lokaler Reset geprüft.');

  const report = await fixture('extended_admincall.js', 'https://fixture.knuddels.de/ac/ac_viewcase.pl?id=4242', shell('<h3>Gemeldet: <span style="color: #900">PrüfNickÄ</span></h3><h3>Typ: Beleidigung</h3><form><textarea id="comment" name="comment"></textarea><input type="button" value="Eingaben übernehmen"></form>'));
  await report.page.locator('#comment').fill('Künstlicher Kommentarentwurf mit Umlauten: Grüße.');
  await report.page.waitForTimeout(700);
  const draft = await report.page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith('acDraft_')));
  assert(draft.some(([, text]) => text.includes('Künstlicher Kommentarentwurf')));
  await report.page.reload(); await report.inject();
  assert.match(await report.page.locator('#comment').inputValue(), /Künstlicher Kommentarentwurf/);
  passed.push('Vollständiger Admincall speichert den Kommentarentwurf und stellt ihn nach einem Seitenwechsel wieder her.');

  const choices = await fixture('extended_admincall.js', 'https://fixture.knuddels.de/ac/ac_viewcase.pl?id=4243', shell('<h3>Gemeldet: <span style="color: #900">PrüfNickÄ</span></h3><h3>Typ: Extremistische Aussage melden</h3><form><div id="judgementInputsDiv"></div><textarea id="comment" name="comment"></textarea><input type="checkbox" id="sanction_reprimand"><input type="button" value="Eingaben übernehmen"></form>'));
  await choices.page.locator('#commonTexts').click();
  assert.equal(await choices.page.locator('#warnDropDownCommon [data-warn-type="AET"]').count(), 20);
  assert.deepEqual(await choices.page.locator('#warnDropDownCommon [data-warn-type="AET"]').allTextContents(), standard.aetWarns.map(topic => topic.title));
  const ableism = choices.page.locator('#warnDropDownCommon a', { hasText: /^Ableismus$/ });
  assert.equal(await ableism.getAttribute('title'), standard.aetWarns[4].description);
  for (const [button, menu] of [['profilePictures', 'warnDropDownProfilePictures'], ['profileContents', 'warnDropDownProfileContents'], ['verifyContents', 'warnDropDownVerify']]) {
    await choices.page.locator('#' + button).dispatchEvent('click');
    await choices.page.locator('#' + button).dispatchEvent('click');
    assert.equal(await choices.page.locator('#' + menu + ' a').count(), 31, 'Wiederholtes Öffnen behält alle normalen Originalthemen ohne Duplikate.');
  }
  await choices.page.locator('#commonTexts').click();
  await ableism.click();
  const selectedComment = await choices.page.locator('#comment').inputValue();
  assert(selectedComment.includes('_*Zusammenfassung / Benennung*_\nAbleismus\n\n_*Sanktion*_'));
  assert(selectedComment.includes(standard.aetWarns[4].comment));
  assert.deepEqual(await choices.page.evaluate(() => window.__copied), [], 'Themenwahl kopiert noch nichts.');
  passed.push('AE-Menü verwendet alle 20 Themen in Reihenfolge mit erklärenden Tooltips; Auswahl bindet Nachricht, Benennung und langen Sanktionstext korrekt. Themenwahl kopiert noch nichts.');

  const forwarding = await fixture('extended_admincall.js', 'https://fixture.knuddels.de/ac/ac_editcase.pl?id=4244', shell('<h3>Gemeldet: <span style="color: #900">PrüfNickÄ</span></h3><h3>Typ: Extremistische Aussage melden</h3><form><textarea id="comment" name="comment"></textarea><input type="submit" value="Weiterleiten"></form>'));
  assert.deepEqual(await forwarding.page.locator('.ae-topic-select option:not([value=\"\"])').allTextContents(), standard.aetWarns.map(topic => topic.title));
  await forwarding.page.locator('.ae-topic-select').selectOption(standard.aetWarns[4].id);
  assert.match(await forwarding.page.locator('#comment').inputValue(), /Benennung\*_\nAbleismus\n\n/);
  assert.deepEqual(await forwarding.page.evaluate(() => window.__copied), []);
  passed.push('Weiterleitung verwendet dieselben 20 AE-Themen und Gruppen; Themenauswahl kopiert dort keinen Sanktionsbefehl.');

  const response = '<div id="content"><hr><div><span style="color: #900">PrüfNickÄ</span><p><a href="ac_search.pl?involvedemail=test%40example.invalid">test@example.invalid</a></p><div>Info:</div><div>29 Jahre, männlich, 123 Minuten (Registriert: 01.01.2020, 12:00), Admin</div></div><hr></div>';
  const ems = await fixture('Extended_EMS.js', 'https://fixture.knuddels.de/ac/ac_search.pl?involvednick=Pruefung', shell('<input id="involvednick" value="PrüfNickÄ"><input id="involvedemail" value="test@example.invalid"><h3>Suchergebnis</h3><table><tr><th>Meldung</th></tr><tr><td><a class="blind" href="ac_viewcase.pl?id=100">Künstlicher Fall 100</a></td></tr></table>'), { response });
  await ems.page.waitForFunction(() => document.querySelector('.nick0')?.textContent.includes('PrüfNickÄ'));
  assert.match(await ems.page.locator('.minutes0').innerText(), /Minuten:\s*123/);
  assert.match(await ems.page.locator('.gender0').innerText(), /29/);
  assert.equal(await ems.page.evaluate(() => window.__gmRequests.length), 1);
  passed.push('Vollständiges EMS-Script ergänzt Nick mit Umlaut, Alter und Minuten aus einer künstlichen Detailantwort.');
  await ems.page.screenshot({ path: join(output, 'ems-result.png'), fullPage: true });
  await ems.page.addScriptTag({ path: jqueryui });
  const admincallVersion = distributionEntries.find(entry => entry.name === 'extended_admincall.js').version;
  await ems.page.evaluate(version => { window.GM_info.script.name = 'Polaroid Extended Admincall'; window.GM_info.script.version = version; }, admincallVersion);
  await ems.page.addScriptTag({ path: distributionPath('extended_admincall.js') });
  assert.match(await ems.page.locator('.nick0').innerText(), /PrüfNickÄ/);
  assert((await ems.page.locator('#footer').innerText()).includes('Extended Admincall ' + admincallVersion));
  passed.push('Admincall und EMS laufen gemeinsam auf derselben Suchseite; die ergänzten EMS-Spalten bleiben erhalten.');

  const photo = await fixture('Extended_Photo_Administration.js', 'https://photo.knuddels.de/photos-admin-profilecontrol.html', '<!doctype html><html lang="de"><meta charset="utf-8"><body><div class="new_photo"><div class="photo_cell_line"><div class="photo_cell_header">Künstliches Foto</div><div><div class="user-info">Prüfperson (männlich, 17)</div></div><img class="userimage" src="samplel.jpg"><select name="p123"><option value="">Bitte wählen</option><option value="Ok">Okay</option></select></div></div></body></html>');
  await photo.page.locator('img.userimage').click();
  assert.equal(await photo.page.locator('select[name=p123]').inputValue(), 'Ok');
  passed.push('Fotoverwaltung setzt bei Bildklick tatsächlich die Okay-Auswahl; kein Formular wird abgesendet.');

  const service = { photoFail: false };
  const single = await fixture('Extended_Photo_Administration.js', 'https://photo.knuddels.de/photos-photo.html', '<!doctype html><html lang="de"><meta charset="utf-8"><body><div id="kmain"><div class="photosingleview"><img class="albumimage" src="samplel.jpg" style="width:240px;height:240px"></div></div></body></html>', service);
  await single.page.locator('.ai-check-button').click();
  await single.page.waitForFunction(() => document.querySelector('.ai-result-container')?.textContent.includes('83'));
  assert(await single.page.locator('img.albumimage').evaluate(element => element.classList.contains('ai-generated-image')));
  await single.page.locator('img.albumimage').evaluate(element => element.src = 'secondl.jpg');
  await single.page.waitForFunction(() => document.querySelector('.ai-check-button')?.textContent === 'KI prüfen' && !document.querySelector('.ai-result-container')?.textContent);
  assert.equal(await single.page.locator('.ai-image-wrapper').count(), 1);
  service.photoFail = true;
  await single.page.locator('.ai-check-button').click();
  await single.page.waitForFunction(() => document.querySelector('.ai-result-container')?.textContent.includes('Prüfdienst'));
  assert(await single.page.locator('.ai-check-button').isEnabled());
  service.photoFail = false;
  await single.page.locator('.ai-check-button').click();
  await single.page.waitForFunction(() => document.querySelector('.ai-result-container')?.textContent.includes('83'));
  passed.push('Foto-KI: vollständiger Ablauf mit künstlicher Antwort, Rücksetzen bei Bildwechsel, behandelter Dienstfehler und erfolgreicher erneuter Versuch.');
  await single.page.screenshot({ path: join(output, 'photo-ai-result.png'), fullPage: true });

  await checkAdmincallPreservation({ fixture, shell, passed });
  await checkReportQuotes({ fixture, shell, passed, output });
  await checkDataSafety({ browser, contexts, jquery, jqueryui, passed, pageErrors });
  await checkCaseAnalysisInBrowser({ fixture, shell, passed, browser, output });
  await checkAdmincallWorkflow({ fixture, shell, standard, passed, output });
  await checkEmsInterface({ fixture, shell, passed, output, jqueryui });
  await checkNativeLayout({ fixture, passed, output, jqueryui });
  }
  if (nativeOnly) await checkNativeLayout({ fixture, passed, output, jqueryui });
  if (!photoOnly && !docsOnly && !nativeOnly) await checkForum({ fixture, passed, output });
  if (!photoOnly && !nativeOnly && !forumOnly) await checkDocumentation({ browser, fixture, shell, passed, output });
  const additionalPhotoErrors = docsOnly || nativeOnly || forumOnly ? 0 : await checkPhotoWorkflow({ fixture, passed, output, fakeImage });
  assert.deepEqual(pageErrors, []);
  const expected = consoles.filter(text => text.startsWith('Extended_Photo_Administration.js:') && /503|404/.test(text));
  assert.equal(consoles.length, expected.length, 'Unerwartete Browserfehler: ' + consoles.join('\n'));
  assert.equal(expected.length, (photoOnly || docsOnly || nativeOnly || forumOnly ? 0 : 4) + additionalPhotoErrors, 'Nur die ausdrücklich nachgebildeten HTTP-Fehler werden erwartet.');
  const result = { passed, pageErrors, expectedPhotoHttpErrors: expected.length, expectedHttp503: expected.filter(text => text.includes('503')).length,
    expectedHttp404: expected.filter(text => text.includes('404')).length, realAccountsUsed: false, liveModerationActions: false, externalServicesMocked: true };
  writeFileSync(join(output, 'results.json'), JSON.stringify(result, null, 2) + '\n');
  if (capturePreview) {
    const destination = join(root, 'project/docs/screenshots');
    mkdirSync(destination, { recursive: true });
    copyFileSync(join(output, 'admincall-textstandard-schmal.png'), join(destination, 'admincall-textstandard.png'));
    copyFileSync(join(output, 'admincall-ae-auswertung.png'), join(destination, 'admincall-ae-auswertung.png'));
    copyFileSync(join(output, 'admincall-verwarnung.png'), join(destination, 'admincall-verwarnung.png'));
    copyFileSync(join(output, 'admincall-protokollzeilen.png'), join(destination, 'admincall-protokollzeilen.png'));
    copyFileSync(join(output, 'ems-suchergebnisse.png'), join(destination, 'ems-suchergebnisse.png'));
    copyFileSync(join(output, 'foto-ki-pruefwert.png'), join(destination, 'foto-ki-pruefwert.png'));
    copyFileSync(join(output, 'forum-uebersicht.png'), join(destination, 'forum-uebersicht.png'));
    copyFileSync(join(output, 'forum-formatierter-beitrag-dark.png'), join(destination, 'forum-themenansicht.png'));
  }
  console.log(JSON.stringify(result, null, 2));
  console.log('Testbilder und Ergebnisse: ' + output);
} catch (error) {
  writeFileSync(join(output, 'failure.json'), JSON.stringify({ error: error.message, passed, pageErrors, consoles }, null, 2));
  throw error;
} finally {
  await Promise.all(contexts.map(context => context.close()));
  await browser.close();
}
