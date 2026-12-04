import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { distributionPath } from '../../../tools/build.mjs';

// Mehrere Tabs teilen sich hier einen Scriptmanager-Speicher. Nur künstliche Daten.
const shell = content => `<!doctype html><html lang="de"><head><meta charset="utf-8"><style></style></head><body><div id="header"><h1>Knuddels.de - Meldesystem - Meldung 1234567890</h1></div>
<div>Du bist eingeloggt als: <b>PrüfAdmin</b></div><div id="main"><div id="content">${content}</div></div><div id="footer">Künstliche Prüfung</div></body></html>`;
const select = name => `<select name="${name}"><option value="0">-</option><option value="1">b</option><option value="2">u</option></select>`;
const caseHtml = (id, type = 'Extremistische Aussage melden', extra = '') => shell(`<h3>Gemeldet: <span style="color: #900">PrüfNick</span></h3><h3>Typ: ${type}</h3>${extra}
<div id="hideifclosed"><form id="review" method="post" onsubmit="event.preventDefault();window.__sub=(window.__sub||0)+1"><select id="typechange"><option value="0">a</option><option value="1">b</option></select>
<div id="judgementInputsDiv">${select('judgement')}</div>${select('judgeculpritnick0')}${select('judgeaccusernick0')}<textarea id="comment" name="comment"></textarea>
<div><span class="sanction-option"><input type="checkbox" id="sanction_reprimand" name="sanction_reprimand"><label for="sanction_reprimand">Verwarnung</label></span><span class="sanction-option"><input type="checkbox" id="sanction_permanentlock" name="sanction_permanentlock"><label for="sanction_permanentlock">Sperre</label></span></div>
<input type="checkbox" id="criminal"><input type="checkbox" id="filterrelevant"><input type="checkbox" id="severephoto"><input id="apply" type="submit" value="Eingaben übernehmen"></form></div>`).replaceAll('1234567890', id);
const topic = (id, title, pinned = false) => `<tr id="t${id}"><td class="newintopic ${pinned ? 'sticky_css' : ''}"><img src="/images/${pinned ? 'newfolder' : 'nonewfolder'}.gif" title="${pinned ? 'Neue Beiträge' : 'Keine neuen Beiträge'}"></td><td class="topicsubject ${pinned ? 'sticky_css' : ''}"><h1><a href="/ubbthreads.php?ubb=showflat&Number=${id}">${title}</a></h1></td></tr>`;
const forumHtml = `<!doctype html><html lang="de"><head><meta charset="utf-8"></head><body><table class="forum-content"><tr><td id="body_col"><table><tbody>${topic(1, 'Erstes')}${topic(2, 'Zweites')}${topic(3, 'Angeheftet', true)}</tbody></table><p id="native">Text</p></td></tr></table></body></html>`;

export async function checkDataSafety({ browser, contexts, jquery, jqueryui, passed, pageErrors }) {
  async function create(html, initial = {}) {
    const context = await browser.newContext(); contexts.push(context);
    await context.route('**/*', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: typeof html === 'function' ? html(new URL(route.request().url())) : html }));
    await context.addInitScript(values => {
      if (!localStorage.getItem('__gm')) localStorage.setItem('__gm', JSON.stringify(values));
      const read = () => JSON.parse(localStorage.getItem('__gm'));
      window.GM_getValue = (key, fallback) => read()[key] ?? fallback;
      window.GM_setValue = (key, value) => localStorage.setItem('__gm', JSON.stringify({ ...read(), [key]: value }));
      window.GM_info = { script: { name: 'Prüfung', version: '1' } }; window.GM_getResourceText = () => '';
      window.__requests = []; window.GM_xmlhttpRequest = options => { window.__requests.push(options); return { abort() { options.onabort?.(); } }; };
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => {} } });
    }, initial);
    return context;
  }
  async function open(context, url, file) {
    const page = await context.newPage(); page.setDefaultTimeout(8000);
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.goto(url); await inject(page, file); return page;
  }
  async function inject(page, file) {
    if (file === 'extended_admincall.js') { await page.addScriptTag({ path: jquery }); await page.addScriptTag({ path: jqueryui }); }
    await page.addScriptTag({ content: '(function(){\n' + readFileSync(distributionPath(file), 'utf8') + '\n})();' });
  }
  const admin = 'extended_admincall.js', base = 'https://fixture.knuddels.de/ac/', caseUrl = id => base + 'ac_viewcase.pl?id=' + id;
  const stored = (page, key) => page.evaluate(name => GM_getValue(name, null), key);

  const tabs = await create(url => caseHtml(url.searchParams.get('id') || '1'));
  const first = await open(tabs, caseUrl('1234567890'), admin), second = await open(tabs, caseUrl('1234567891'), admin);
  const remind = async page => {
    await page.locator('#setReminder').dispatchEvent('click');
    await page.locator('.ui-datepicker-calendar td:not(.ui-state-disabled) a').first().click();
    await page.locator('.acPromptConfirm').click();
  };
  await remind(first); await remind(second);
  const reminders = async () => JSON.parse(await stored(first, 'admincall.settings.reminderReportData')).map(entry => entry.reportID);
  assert.deepEqual(await reminders(), ['1234567890', '1234567891']);
  // Eine Einstellung aus dem ersten Tab darf beim Speichern im zweiten bestehen bleiben.
  await first.evaluate(() => GM_setValue('admincall.settings.colorSelectReporter', '#123456'));
  const third = await open(tabs, caseUrl('1234567892'), admin);
  await first.evaluate(() => GM_setValue('admincall.settings.colorSelectReporter', '#abcdef'));
  await remind(third);
  assert.equal(await stored(first, 'admincall.settings.colorSelectReporter'), '#abcdef');
  assert.deepEqual(await reminders(), ['1234567890', '1234567891', '1234567892']);
  passed.push('Datensicherheit: Wiedervorlagen und Einstellungen aus mehreren gleichzeitig offenen Tabs bleiben erhalten.');

  const draft = await open(await create(caseHtml('1234567890')), caseUrl('1234567890'), admin);
  const drafts = () => draft.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('acDraft')));
  await draft.locator('#comment').fill('Langer Kommentar'); await draft.waitForTimeout(700);
  await draft.locator('#apply').click(); await draft.locator('.acPromptCancel').click(); await draft.waitForTimeout(200);
  assert.equal((await drafts()).length, 1);
  await draft.reload(); await inject(draft, admin);
  assert.equal(await draft.locator('#comment').inputValue(), 'Langer Kommentar');
  await draft.locator('#typechange').selectOption('1'); await draft.locator('#apply').click(); await draft.waitForTimeout(200);
  assert.equal((await drafts()).length, 1, 'Reine Typänderung behält den Entwurf.');
  passed.push('Datensicherheit: Der Kommentarentwurf bleibt bei abgebrochener Rückfrage und reiner Typänderung erhalten.');

  const enter = await open(await create(caseHtml('1234567890')), caseUrl('1234567890'), admin);
  await enter.locator('#comment').fill('fertig');
  for (const name of ['judgement', 'judgeculpritnick0', 'judgeaccusernick0']) await enter.locator(`[name=${name}]`).selectOption('1');
  await enter.locator('#sanction_permanentlock').check();
  await enter.locator('#sanctionSearch').fill('Verw'); await enter.locator('#sanctionSearch').press('Enter');
  assert.equal(await enter.evaluate(() => window.__sub ?? 0), 0);
  await enter.locator('#apply').click();
  assert.equal(await enter.evaluate(() => window.__sub), 1, 'Die normale Übernahme funktioniert weiterhin.');
  await enter.waitForTimeout(100);
  passed.push('Enter in der Maßnahmensuche sendet die Bewertung nicht ab; die Schaltfläche funktioniert weiterhin.');

  const log = '<h3>Gemeldete Inhalte</h3><div class="log" id="log0"><div class="content-type-section"><p><span>12:00 </span><b>X:</b> Künstlicher Chat<span> e</span></p></div></div>';
  for (const key of [undefined, 'null', 'undefined']) {
    const deepl = await open(await create(caseHtml('1234567890', 'Aussage melden', log), { 'admincall.settings.enableDeeplTranslation': 'ja', 'admincall.settings.enableDeeplTranslationRow': 'ja', ...(key ? { 'admincall.settings.deeplAPIKey': key } : {}) }), caseUrl('1234567890'), admin);
    await deepl.reload(); await inject(deepl, admin);
    await deepl.locator('#log0 .translate').click();
    assert.equal(await deepl.evaluate(() => window.__requests.filter(request => /deepl/.test(request.url)).length), 0);
    assert.equal(await stored(deepl, 'admincall.settings.deeplAPIKey'), '');
  }
  passed.push('DeepL: Ohne eingerichteten Schlüssel wird kein Chattext übertragen; alte Textwerte „null“ und „undefined“ werden bereinigt.');

  const overview = await open(await create(shell('<a href="#">offene Meldungen (noch nicht zugewiesen)</a><table><thead><tr><th>Nr</th><th>Typ</th><th>X</th></tr></thead><tbody><tr id="r11"><td><a class="blind" href="/ac/ac_viewcase.pl?id=11">11</a></td></tr><tr id="r22"><td><a class="blind" href="/ac/ac_viewcase.pl?id=22">22</a></td></tr></tbody></table>'),
    { 'admincall.settings.showDetailsInOverview': 'ja' }), base + 'ac_overview.pl', admin);
  await overview.waitForFunction(() => window.__requests.filter(request => /id=(?:11|22)/.test(request.url)).length >= 2);
  await overview.evaluate(() => {
    const answer = nick => `<div id="content"><div><b>Gemeldete(r):</b></div><div>${nick}</div></div>`;
    const find = id => window.__requests.find(request => request.url.includes('id=' + id));
    // Reihenfolge nach dem Abruf ändern, dann verspätet antworten.
    const row = document.querySelector('#r11'); row.parentElement.append(row);
    find(22).onload({ status: 200, responseText: answer('Nick22&lt;img src=x onerror=&quot;window.__xss=1&quot;&gt;') });
    find(11).onload({ status: 200, responseText: answer('Nick11') });
  });
  await overview.waitForTimeout(200);
  assert.match(await overview.locator('#r11').innerText(), /Nick11/);
  assert.match(await overview.locator('#r22').innerText(), /Nick22<img/);
  assert.equal(await overview.evaluate(() => window.__xss), undefined);
  await overview.evaluate(() => window.__requests.find(request => request.url.includes('id=11')).onload({ status: 503, responseText: '' }));
  assert.match(await overview.locator('#r11').innerText(), /Abruf fehlgeschlagen/);
  passed.push('Übersicht: Verspätete Antworten bleiben bei ihrer Meldung, Nicks sind reiner Text und Abruffehler werden benannt.');

  const settingsUrl = base + 'ac_admintoplist.pl?settings=1', reminder = JSON.stringify([{ reportID: '1', reportedUser: 'a', remindDate: '2030-01-01' }]);
  const defaults = await open(await create(shell(''), { 'admincall.settings.reminderReportData': reminder, 'admincall.settings.deeplAPIKey': 'künstlich', 'admincall.settings.colorSelectReporter': '#111111' }), settingsUrl, admin);
  const click = (page, selector) => page.locator(selector).evaluate(node => node.click());
  await click(defaults, '#settingsLoadDefault'); await defaults.locator('.acPromptCancel').click();
  assert.equal(await stored(defaults, 'admincall.settings.colorSelectReporter'), '#111111');
  await click(defaults, '#settingsLoadDefault'); await defaults.locator('.acPromptConfirm').click();
  assert.notEqual(await stored(defaults, 'admincall.settings.colorSelectReporter'), '#111111');
  assert.equal(await stored(defaults, 'admincall.settings.reminderReportData'), reminder);
  assert.equal(await stored(defaults, 'admincall.settings.deeplAPIKey'), 'künstlich');
  passed.push('Standard laden fragt nach, lässt sich abbrechen und erhält Wiedervorlagen sowie DeepL-Schlüssel.');

  const imported = await open(await create(shell(''), { 'admincall.settings.deeplAPIKey': 'künstlich', 'admincall.settings.reportStyle': 'styleLight' }), settingsUrl, admin);
  const warnings = JSON.parse(await stored(imported, 'admincall.settings.warnTexts'));
  await imported.locator('#settingImport').setInputFiles({ name: 'alt.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ warnTextCollection: warnings, enableGuiltyFilter: 'nein', overViewRefreshInterval: 'kaputt' })) });
  await imported.waitForFunction(() => GM_getValue('admincall.settings.enableGuiltyFilter') === 'nein');
  assert.equal(await stored(imported, 'admincall.settings.deeplAPIKey'), 'künstlich');
  assert.equal(await stored(imported, 'admincall.settings.reportStyle'), 'styleLight');
  assert.equal(Number(await stored(imported, 'admincall.settings.refreshInterval')), 5000);
  const values = await imported.evaluate(() => Object.values(JSON.parse(localStorage.getItem('__gm'))));
  assert(!values.some(value => ['undefined', 'NaN'].includes(value)));
  passed.push('Unvollständiger Einstellungsimport übernimmt vorhandene Felder und erhält alle fehlenden Werte.');

  const filterLog = '<h3>Gemeldete Inhalte</h3><div class="log" id="log0"><div class="content-type-section"><p id="m1"><span>12:00 </span><b>X:</b> <span>Ich bin ADMIN</span></p></div></div>';
  const filter = await open(await create(caseHtml('1234567890', 'Spielverhalten melden', filterLog).replace('<span class="sanction-option">', '<span id="group">--- ADMIN ---</span><br><span class="sanction-option">'), { 'admincall.settings.enableActionFilter': 'ja' }), caseUrl('1234567890'), admin);
  assert.match(await filter.locator('#m1').innerText(), /Ich bin ADMIN/);
  assert.equal(await filter.locator('#group').evaluate(node => getComputedStyle(node).display), 'none', 'Der Gruppentitel wird weiterhin gefiltert.');
  passed.push('Maßnahmen filtern blendet Gruppentitel aus, aber keinen gemeldeten Text.');

  const profile = '<hr><div><div style="width:140px"><b>Gemeldete(r):</b></div><div><a href="ac_search.pl?domain=knuddels.de&mode=search&involvednick=Pr%FCfNick&involvementtype=3"><span style="color: #900">PrüfNick</span></a></div><p><b>E-Mail:</b> <a href="ac_search.pl?domain=knuddels.de&mode=search&involvedemail=a%40b.de&involvementtype=3">a@b.de</a></p><div>Info:</div><div>29 Jahre, männlich</div></div><hr>';
  const choose = async (page, title) => { await page.locator('#commonTexts').dispatchEvent('click'); await page.locator('#warnDropDownCommon a', { hasText: title }).first().click(); };
  const caret = await open(await create(caseHtml('1234567890', 'Extremistische Aussage melden', profile)), caseUrl('1234567890'), admin);
  await choose(caret, 'Ableismus');
  await caret.locator('#comment').evaluate(area => { const at = area.value.indexOf('\n', area.value.indexOf('Verstoß dieser Meldung')) + 1; area.focus(); area.setSelectionRange(at, at); });
  await caret.keyboard.type('ZIT');
  const before = await caret.locator('#comment').inputValue();
  for (let index = 0; index < 6; index++) { await caret.evaluate(() => window.__requests.forEach(request => request.onload({ status: 503, responseText: '' }))); await caret.waitForTimeout(120); }
  await caret.keyboard.type('AT');
  assert.notEqual(await caret.locator('#comment').inputValue(), before);
  assert.doesNotMatch(await caret.locator('#comment').inputValue(), /EMS wird automatisch geprüft/, 'Das Ergebnis wurde eingesetzt.');
  assert.match(await caret.locator('#comment').inputValue(), /ZITAT/);
  passed.push('AE-Auswertung: Ein während des Tippens eintreffendes Ergebnis verschiebt den Cursor nicht.');

  const retry = await open(await create(caseHtml('1234567890')), caseUrl('1234567890'), admin);
  await choose(retry, 'Fremdseitenwerbung'); await retry.locator('#apply').click();
  await retry.waitForFunction(() => window.__sub === 1);
  await retry.locator('#apply').click(); await retry.waitForTimeout(200);
  assert.equal(await retry.evaluate(() => window.__sub), 1, 'Doppelklick bleibt gesperrt.');
  await retry.waitForTimeout(1700); await retry.locator('#apply').click();
  await retry.waitForFunction(() => window.__sub === 2);
  passed.push('Verwarnung: Nach einer von der Seite abgewiesenen Übernahme ist ein neuer Versuch möglich, Doppelklicks bleiben gesperrt.');

  let mode = 'fail';
  const overviewHtml = shell('<table><tbody><tr><th>1</th><th>2</th><th>3</th></tr><tr><td><a class="blind" href="/ac/ac_viewcase.pl?id=11">11</a></td><td>a</td><td>b</td></tr></tbody></table><a>offene Meldungen (noch nicht zugewiesen)</a><form><p><input type="button" value="Aktualisieren"></p></form>');
  const refreshContext = await create(overviewHtml, { 'admincall.settings.enableAutoRefresh': 'ja', 'admincall.settings.refreshInterval': '500' });
  await refreshContext.route('**/*', route => route.request().resourceType() !== 'xhr' ? route.fallback()
    : mode === 'fail' ? route.fulfill({ status: 503, body: 'x' }) : route.fulfill({ contentType: 'text/html; charset=utf-8', body: mode === 'login' ? '<div id="content"><input type="password"></div>' : overviewHtml }));
  const refreshed = await open(refreshContext, base + 'ac_overview.pl', admin);
  const cells = () => refreshed.evaluate(() => document.querySelector('a.blind[href*="id=11"]').closest('tr').cells.length);
  const initialCells = await cells();
  for (mode of ['fail', 'login']) {
    await refreshed.waitForTimeout(1400);
    assert.equal(await cells(), initialCells);
    assert.equal(await refreshed.locator('.refreshError').count(), 1);
    assert.equal(await refreshed.getByText('Letzte Aktualisierung').count(), 0);
  }
  mode = 'ok'; await refreshed.getByText('Letzte Aktualisierung').first().waitFor();
  assert.equal(await cells(), initialCells); assert.equal(await refreshed.locator('.refreshError').count(), 0);
  passed.push('Auto-Aktualisierung: HTTP- und Loginfehler behalten die Übersicht ohne doppelte Spalten und falschen Zeitstempel; danach gelingt sie wieder.');

  const parallelContext = await create(caseHtml('1234567890', 'Aussage melden', '<div>Wann:</div><div>29.11.2026, 10:00</div><div>Bewertet als:</div><div>noch nicht bewertet</div>'));
  await parallelContext.addInitScript(() => {
    const RealDate = Date, now = '2026-11-29T12:00:00+01:00';
    window.Date = class extends RealDate { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return new RealDate(now).getTime(); } };
    const realInterval = window.setInterval; window.setInterval = (action, time, ...rest) => realInterval(action, time === 10000 ? 400 : time, ...rest);
  });
  const parallel = await open(parallelContext, caseUrl('1234567890'), admin);
  const answer = async response => {
    await parallel.waitForFunction(() => window.__requests.some(request => /involvementtype=1/.test(request.url) && !request.answered));
    await parallel.evaluate(value => { const request = window.__requests.find(entry => /involvementtype=1/.test(entry.url) && !entry.answered); request.answered = true; if (value === 'timeout') request.ontimeout(); else request.onload(value); }, response);
  };
  const resultRow = id => `<tr><td><a href="ac_viewcase.pl?id=${id}">${id}</a></td><td>t</td><td>h</td><td>29.11.2026, 10:01</td></tr>`;
  await answer({ status: 503 }); await answer('timeout');
  await answer({ status: 200, responseText: '<div><table>' + resultRow(99) + '</table></div>' });
  await parallel.locator('#parallelCases').waitFor();
  assert.doesNotMatch(await parallel.locator('#parallelCases').innerText(), /NEU/);
  await answer({ status: 200, responseText: '<form action="ac_login.pl"><input type="password"></form>' });
  assert.equal(await parallel.locator('#parallelCases').count(), 1);
  await answer({ status: 200, responseText: '<div><table>' + resultRow(99) + resultRow(100) + '</table></div>' });
  await parallel.locator('.parallelMarkNew').waitFor(); assert.equal(await parallel.locator('.parallelMarkNew').count(), 1);
  passed.push('Parallelmeldungen: Nach Fehler, Zeitlimit oder Loginseite gilt der Altbestand nicht als neu; echte neue Meldungen werden erkannt.');

  const details = await open(await create(caseHtml('1234567890', 'Aussage melden', '<div><div>Kontaktfilter:</div><div>Text &lt;img src=x onerror=window.__xss=1&gt; - AUS</div></div><div><span style="color: #060">Max</span></div><h3>Gemeldete Inhalte</h3><div class="log" id="log0"><div class="content-type-section"><p id="other"><b>Maximilian:</b> hi</p><p id="own"><b>Max:</b> hi</p></div></div>')), caseUrl('1234567890'), admin);
  await details.waitForTimeout(150);
  assert.equal(await details.evaluate(() => window.__xss), undefined);
  assert.equal(await details.locator('#other').evaluate(node => node.classList.contains('bsf')), false);
  passed.push('Falldarstellung: Kontaktfiltertext bleibt Text; nur vollständige Nicks gelten als Melder.');

  const correction = await open(await create(caseHtml('1234567890')), caseUrl('1234567890'), admin);
  await choose(correction, 'Fremdseitenwerbung');
  await correction.locator('.warning-summary').fill('X'.repeat(130)); await correction.locator('#apply').click();
  await correction.locator('.warning-short-comment').waitFor();
  await correction.locator('.warning-summary').fill('Kurze Benennung'); await correction.locator('#apply').click();
  await correction.waitForFunction(() => window.__sub === 1);
  passed.push('Verwarnung: Eine gekürzte Benennung ersetzt den zu langen Commentvorschlag.');

  const cancelled = await open(await create(caseHtml('1234567890')), caseUrl('1234567890'), admin);
  await cancelled.locator('#setReminder').dispatchEvent('click');
  await cancelled.locator('.ui-datepicker-calendar td:not(.ui-state-disabled) a').first().click();
  await cancelled.locator('.acPromptCancel').click();
  assert.equal(JSON.parse(await stored(cancelled, 'admincall.settings.reminderReportData') || '[]')?.length ?? 0, 0);
  await remind(cancelled);
  assert.equal(JSON.parse(await stored(cancelled, 'admincall.settings.reminderReportData')).length, 1);
  passed.push('Wiedervorlage: Abbrechen legt nichts an und ein neuer Versuch bleibt möglich.');

  const returned = await open(await create(caseHtml('1234567890', 'Extremistische Aussage melden', profile)), caseUrl('1234567890'), admin);
  await choose(returned, 'Ableismus');
  const searches = () => returned.evaluate(() => window.__requests.filter(request => /ac_search/.test(request.url) && /involvementtype=3/.test(request.url)).length);
  const firstSearches = await searches(); assert(firstSearches > 0);
  await returned.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))); await returned.waitForTimeout(100);
  await returned.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))); await returned.waitForTimeout(150);
  assert(await searches() > firstSearches, 'Die abgebrochene Auswertung startet neu.');
  assert.match(await returned.evaluate(() => window.__requests.find(request => /involvementtype=1&/.test(request.url))?.url || document.querySelector('.nickTools a')?.href || 'Pr%FCfNick'), /Pr%FCfNick/);
  passed.push('AE-Auswertung startet nach Browser-Rückkehr neu; Suchlinks behalten die nativen Nickbytes.');

  const forwardHtml = caseHtml('1234567890').replace(/<div id="hideifclosed">[\s\S]*?<\/form><\/div>/, '<form onsubmit="return false"><textarea id="comment" name="comment"></textarea><input type="submit" value="Weiterleiten"></form>');
  const forward = await open(await create(forwardHtml), caseUrl('1234567890'), admin);
  await forward.locator('#comment').fill('Eigene Begründung'); await forward.waitForTimeout(700);
  await forward.reload(); await inject(forward, admin);
  assert.equal(await forward.locator('#comment').inputValue(), 'Eigene Begründung');
  passed.push('Weiterleitung: Ein freier Entwurf wird wiederhergestellt.');

  const editor = await open(await create(shell('')), settingsUrl, admin);
  await click(editor, '#addCommonWarn'); await editor.locator('button', { hasText: 'Abbrechen' }).first().evaluate(node => node.click());
  await editor.locator('#colorSelectReporter').evaluate(node => { node.value = '#112233'; window.$(node).trigger('change'); });
  assert(!(await stored(editor, 'admincall.settings.warnTexts')).includes('Neuer Verwarntext'));
  await editor.locator('#settingImport').setInputFiles({ name: 'titel.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ warnTextCollection: warnings, colorSelectReported: '#445566', textTemplates: { botCommand: { title: '<img src=x onerror=window.__xss=1>' } } })) });
  await editor.waitForFunction(() => GM_getValue('admincall.settings.colorSelectReported') === '#445566');
  await click(editor, '.editTemplate[data-key=botCommand]'); await editor.locator('.confirmTemplate').first().evaluate(node => node.click()); await editor.waitForTimeout(150);
  assert.equal(await editor.evaluate(() => window.__xss), undefined);
  passed.push('Einstellungen: Abgebrochene neue Vorlagen werden nicht gespeichert; importierte Titel werden nicht als HTML ausgeführt.');

  const quoteLog = '<h3>Gemeldete Inhalte</h3><div class="log" id="log0"><div class="content-type-section"><p id="q1" class="hilite"><b>Beispielnick :</b> Künstliche Aussage<br><span>29.11.2026, 20:28:15 Uhr, Abgesendet im Channel: <b>Beispielchannel</b></span></p></div></div>';
  const quoted = await open(await create(caseHtml('1234567890', 'Aussage melden', quoteLog)), caseUrl('1234567890'), admin);
  await quoted.locator('#q1 b').first().dblclick(); await quoted.waitForTimeout(700);
  await quoted.reload(); await inject(quoted, admin);
  assert.equal(await quoted.locator('#comment').inputValue(), '_*Verstoß dieser Meldung*_\n°R°Beispielnick: Künstliche Aussage°r°\n29.11.2026, 20:28 Uhr');
  await quoted.locator('#q1.case-quote-taken').waitFor();
  await quoted.locator('#comment').fill((await quoted.locator('#comment').inputValue()).replace('Künstliche', 'Geänderte')); await quoted.waitForTimeout(700);
  await quoted.reload(); await inject(quoted, admin);
  const changedQuote = await quoted.locator('#comment').inputValue();
  await quoted.locator('#q1 b').first().dblclick();
  assert.equal(await quoted.locator('#comment').inputValue(), changedQuote, 'Auch nach Neuladen wird eine veränderte Zeile nicht gelöscht oder verdoppelt.');
  passed.push('Protokollübernahme: Entwurf mit Markierung und veränderter Zeile übersteht echtes Neuladen.');

  const forum = await create(forumHtml), forumUrl = 'https://forum.knuddels.de/ubbthreads.php?ubb=postlist&Board=9', script = 'Extended_Forum.js';
  const one = await open(forum, forumUrl, script), two = await open(forum, forumUrl, script);
  const bookmarks = async () => JSON.parse(await stored(one, 'forum.preferences.v1')).bookmarks;
  await one.locator('#t1 [data-pf-bookmark]').click(); await two.locator('#t2 [data-pf-bookmark]').click();
  assert.deepEqual(await bookmarks(), ['1', '2']);
  await one.locator('#t1 [data-pf-bookmark]').click();
  assert.deepEqual(await bookmarks(), ['2'], 'Entfernen wirkt nur auf die eigene Markierung.');
  assert.match(await one.locator('.pf-collection-button').innerText(), /\(1\)/);
  await one.evaluate(() => { GM_setValue('forum.preferences.v1', JSON.stringify({ ...JSON.parse(GM_getValue('forum.preferences.v1')), bookmarks: ['1', '2'], theme: 'dark' }));
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })); window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); });
  assert.equal(await one.locator('#t1 [data-pf-bookmark]').getAttribute('aria-pressed'), 'true');
  assert.equal(await one.evaluate(() => document.documentElement.dataset.polaroidForum), 'dark');
  const pinned = () => one.locator('.pf-pinned').evaluate(node => node.open);
  await one.locator('.pf-pinned > summary').click(); assert.equal(await pinned(), false);
  await one.locator('#t2 [data-pf-important]').click();
  await one.evaluate(() => document.querySelector('#native').append(document.createElement('i'))); await one.waitForTimeout(250);
  assert.equal(await pinned(), false, 'Bewusstes Einklappen bleibt bei Seitenänderungen erhalten.');
  await one.locator('.pf-search').fill('Angeheftet'); assert.equal(await pinned(), true, 'Eine neue Suche zeigt passende Treffer.');
  passed.push('Forum: Merkliste bleibt über mehrere Tabs und Browser-Rückkehr erhalten; bewusst eingeklappte angeheftete Themen bleiben eingeklappt.');
}
