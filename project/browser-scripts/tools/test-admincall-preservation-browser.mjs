import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Beibehaltene Nutzerwege mit dem vollständigen Script, ohne produktive Übernahmen.
export async function checkAdmincallPreservation({ fixture, shell, passed }) {
  const sanctions = ['reprimand', 'permanentlock', 'ban', 'profilecontentdelete', 'photodelete', 'photoblocktemp', 'photoblockpermanent', 'photohide', 'photomove'];
  const form = '<form onsubmit="event.preventDefault();window.__submitted=true"><div id="judgementInputsDiv">'
    + ['judgement', 'judgeculpritnick0', 'judgeaccusernick0'].map(name => '<select name="' + name + '"><option value="0">Offen</option><option value="1">Berechtigt</option></select>').join('') + '</div>'
    + '<textarea id="comment" name="comment"></textarea>'
    + sanctions.map(name => '<input type="checkbox" id="sanction_' + name + '">').join('')
    + '<input type="checkbox" id="criminal"><input type="checkbox" id="filterrelevant"><input type="checkbox" id="severephoto"><input type="checkbox" name="underage"></form>';
  const make = (type, options = {}, extra = '') => fixture('extended_admincall.js', 'https://fixture.knuddels.de/ac/ac_viewcase.pl?id=4242',
    shell('<h3>Gemeldet: <span style="color:#900">PrüfNickÄ</span></h3><h3>Typ: ' + type + '</h3>' + form + extra),
    { now: '2026-11-17T12:00:00+01:00', ...options });
  const personal = { botCommand: { text: 'Eigener Bot-Kommentar °E° \\_\nAbsatz' }, fakeAgeCommand: { macroText: 'Eigener Altersnachweis' } };
  const settings = { 'admincall.settings.enableActionFilter': 'nein', 'admincall.settings.commentTemplates': JSON.stringify(personal) };
  const views = {};
  for (const type of ['Allgemein', 'Profilbilder', 'Alter']) views[type] = await make(type, { initialStorage: settings });
  const cases = [
    ['Allgemein', null, '#botCommand', '/macro bot:PrüfNickÄ|4242', 'Eigener Bot-Kommentar', 'permanentlock'],
    ['Allgemein', null, '#scammerCommand', '/macro scammer:PrüfNickÄ|4242', 'Scammer', 'ban'],
    ['Allgemein', '#nagbCommand', '#nagbDropDown a[id="beleidigend"]', '/macro nagb:PrüfNickÄ|4242', '_beleidigend_', 'permanentlock'],
    ['Allgemein', null, '#vknCommand', '/macro vkn:PrüfNickÄ|4242', '[Begründung]', 'profilecontentdelete'],
    ['Allgemein', null, '#paarCommand', '/macro paar:PrüfNickÄ|4242', 'Paarnick', 'permanentlock'],
    ['Allgemein', '#provoCommand', '#provoDropDown a[id="Stas"]', '/macro provo:PrüfNickÄ|Stas|4242', '_Stas_', 'ban'],
    ['Allgemein', null, '#srelCommand', '/macro srel:PrüfNickÄ|4242', '[Begründung]', 'permanentlock'],
    ['Profilbilder', null, '#ftCommand', '/macro ft:PrüfNickÄ|4242', '7 Tage ULS', 'photodelete'],
    ['Profilbilder', null, '#scamCommand', '/macro scam:PrüfNickÄ|4242', '[Scamlink]', 'photohide'],
    ['Profilbilder', '#ki', '#kiDropDown a[id="agb"]', null, 'AGB Verstoß entfernt', 'photodelete'],
    ['Profilbilder', '#ki', '#kiDropDown a[id="fake"]', null, 'Fakeversuch ausgeblendet', 'photohide'],
    ['Profilbilder', null, '#agbCommand', null, '[Beschreibung]', 'photoblocktemp'],
    ['Profilbilder', '#recognizable', '#recognizableDropDown a[id="4"]', null, '4. Verstoß nicht erkennbar', 'photoblocktemp'],
    ['Profilbilder', '#self', '#selfDropDown a[id="6"]', '/comment PrüfNickÄ:PROFILE~PROFILE Perma ULS wg. 6. Verstoß nicht erkennbar / selbst 4242', '6. Verstoß nicht selbst', 'photoblockpermanent'],
    ['Alter', null, '#tyCommand', '/macro ty:PrüfNickÄ|4242', 'jünger als 18', 'permanentlock'],
    ['Alter', null, '#vslCommand', '/macro verifylock:PrüfNickÄ|Berechtigte Zweifel an den Angaben - NW erforderlich|4242', 'Berechtigte Zweifel', 'permanentlock'],
    ['Alter', '#fakeCommand', '#fakeDropDown a[id="age"]', '/macro fake:PrüfNickÄ|Eigener Altersnachweis|4242', 'abweichendes Alter', 'ban'],
    ['Alter', '#fakeCommand', '#fakeDropDown a[id="gender"]', '/macro fake:PrüfNickÄ|Gibt abweichendes Geschlecht zu|4242', 'abweichendes Geschlecht', 'ban']
  ];
  for (const [type, opener, selector, command, comment, sanction] of cases) {
    const page = views[type].page;
    await page.evaluate(() => window.__copied = []);
    if (opener) await page.locator(opener).click();
    await page.locator(selector).click();
    assert((await page.locator('#comment').inputValue()).includes(comment), selector);
    assert(await page.locator('#sanction_' + sanction).isChecked(), selector);
    assert.equal(await page.locator('[name="judgement"]').inputValue(), '1');
    assert.deepEqual(await page.evaluate(() => window.__copied), command ? [command] : [], selector);
    assert(!(await page.evaluate(() => window.__submitted)), 'Makroauswahl sendet kein natives Formular.');
  }
  const reference = views.Allgemein.page;
  await reference.locator('#aetCopyReportLink').click();
  await reference.locator('#aetCopyReportKCode').click();
  assert.deepEqual((await reference.evaluate(() => window.__copied)).slice(-2), ['*4.242', '°>/meldung 4.242<°']);
  passed.push('Paket 8 / A-04,Q-40: 18 beibehaltene Makro-/Foto-Kommentarwege mit konkretem Nick, Maßnahmen, Platzhaltern und persönlichen Vorlagen; Meldenummer und KCode kopieren, kein Formular abgesendet.');

  await reference.locator('#setReminder').click();
  await reference.locator('.ui-datepicker-calendar td:not(.ui-state-disabled) a').first().click();
  const note = 'Rückmeldung <b>wörtlich</b> & weitere Prüfung';
  await reference.locator('#acPrompt .acPromptInput').fill(note);
  await reference.locator('#acPrompt .acPromptConfirm').click();
  const reminders = await reference.evaluate(() => JSON.parse(GM_getValue('admincall.settings.reminderReportData')));
  assert.equal(reminders.length, 1); assert.equal(reminders[0].note, note); assert.equal(reminders[0].reportedUser, 'PrüfNickÄ');
  await reference.reload(); await views.Allgemein.inject();
  assert(!(await reference.locator('#setReminder').isVisible()), 'Gespeicherte Wiedervorlage nach Neustart nicht doppelt anbieten.');
  assert.equal(await reference.evaluate(() => JSON.parse(GM_getValue('admincall.settings.reminderReportData')).length), 1);
  const overview = await fixture('extended_admincall.js', 'https://fixture.knuddels.de/ac/ac_overview.pl?state=3', shell('<h3>offene Meldungen</h3><table></table>'), {
    initialStorage: { 'admincall.settings.reminderReportData': JSON.stringify(reminders) }
  });
  const row = overview.page.locator('tr[data-report="4242"]');
  assert.equal(await row.locator('.remindNote').inputValue(), note);
  assert.equal(await row.locator('a').evaluate(link => link.href), 'https://fixture.knuddels.de/ac/ac_viewcase.pl?domain=knuddels.de&id=4242');
  await row.locator('.remindNote').fill('Geprüfte neue Notiz'); await row.locator('.remindNote').dispatchEvent('change');
  assert.equal(await overview.page.evaluate(() => JSON.parse(GM_getValue('admincall.settings.reminderReportData'))[0].note), 'Geprüfte neue Notiz');
  await row.locator('.removeRemind').click();
  assert.deepEqual(await overview.page.evaluate(() => JSON.parse(GM_getValue('admincall.settings.reminderReportData'))), []);
  assert.equal(await overview.page.locator('tr[data-report]').count(), 0);
  passed.push('Paket 8 / A-04,Q-40: Wiedervorlage über Datum und Notiz anlegen, nach Neustart erhalten, Übersicht mit Falllink, Notiz ändern und gezielt entfernen; persönliche Speicher bleiben isoliert.');

  const config = await fixture('extended_admincall.js', 'https://fixture.knuddels.de/ac/ac_overview.pl?settings=1', shell(''), {
    initialStorage: { ...settings, 'admincall.settings.reminderReportData': JSON.stringify(reminders) }
  });
  const downloadEvent = config.page.waitForEvent('download');
  await config.page.locator('#settingExport').click();
  const exported = JSON.parse(readFileSync(await (await downloadEvent).path(), 'utf8'));
  assert.deepEqual(exported.remindReports, reminders);
  assert.equal(exported.textTemplates.botCommand.text, personal.botCommand.text);
  const target = await fixture('extended_admincall.js', 'https://fixture.knuddels.de/ac/ac_overview.pl?settings=1', shell(''));
  const importConfig = async value => {
    await target.page.locator('#settingImport').setInputFiles({ name: 'synthetische-einstellungen.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(value)) });
  };
  await importConfig(exported);
  await target.page.waitForFunction(() => document.querySelector('#toast-container')?.textContent.includes('erfolgreich importiert'));
  const readSaved = () => target.page.evaluate(() => ({ reminders: GM_getValue('admincall.settings.reminderReportData'), templates: GM_getValue('admincall.settings.commentTemplates'), style: GM_getValue('admincall.settings.reportStyle') }));
  const saved = await readSaved();
  assert.deepEqual(JSON.parse(saved.reminders), reminders);
  assert.equal(JSON.parse(saved.templates).botCommand.text, personal.botCommand.text);
  await importConfig({ ...exported, currentStyle: 'Light', remindReports: [{ reportID: '<b>ungültig</b>', reportedUser: 'Prüfung', remindDate: 'kein Datum' }] });
  await target.page.waitForFunction(() => document.querySelector('#toast-container')?.textContent.includes('Wiedervorlagen sind ungültig'));
  assert.deepEqual(await readSaved(), saved, 'Ungültige Wiedervorlagen verhindern den gesamten Import vor jeder Änderung.');
  const withoutReminders = { ...exported, currentStyle: 'Light' }; delete withoutReminders.remindReports;
  await importConfig(withoutReminders);
  await target.page.waitForFunction(() => GM_getValue('admincall.settings.reportStyle') === 'Light');
  assert.equal((await readSaved()).reminders, saved.reminders, 'Ein fehlendes Erinnerungsfeld erhält vorhandene Wiedervorlagen.');
  await importConfig({ ...exported, remindReports: [] });
  await target.page.waitForFunction(() => GM_getValue('admincall.settings.reminderReportData') === '[]');
  assert.deepEqual(JSON.parse((await readSaved()).reminders), [], 'Ein ausdrücklich leerer exportierter Bestand wird wiederhergestellt.');
  passed.push('Paket 8 / A-04,Q-40: vollständiger Einstellungs-Export/Import stellt persönliche Makrovorlagen und Wiedervorlagen wieder her; ungültige Erinnerungsdaten verändern weder Texte noch Darstellung oder Speicher.');

  const log = '<h3>Gemeldete Inhalte</h3><div class="log" id="log0"><div class="content-type-section"><p><span>12:00 </span><b>PrüfNickÄ:</b> Hello &amp; welcome<span> Ende</span></p></div></div>';
  const translationSettings = { 'admincall.settings.enableDeeplTranslation': 'ja', 'admincall.settings.enableDeeplTranslationRow': 'ja', 'admincall.settings.deeplAPIKey': 'synthetic-translation-key' };
  const disabled = await make('Allgemein', { initialStorage: { ...translationSettings, 'admincall.settings.enableDeeplTranslation': 'nein' } }, log);
  assert.equal(await disabled.page.locator('.translate').count(), 0);
  const missingKey = await make('Allgemein', { initialStorage: { ...translationSettings, 'admincall.settings.deeplAPIKey': '' } }, log);
  await missingKey.page.locator('#log0 .translate').click();
  assert((await missingKey.page.locator('#toast-container').innerText()).includes('zuerst einen API-Schlüssel'));
  assert(!(await missingKey.page.evaluate(() => window.__gmRequests)).some(url => url.includes('deepl.com')));
  const translated = await make('Allgemein', { initialStorage: translationSettings }, log);
  const page = translated.page;
  await page.evaluate(() => {
    window.__translationRequests = [];
    window.GM_xmlhttpRequest = options => { window.__translationRequests.push({ method: options.method, url: options.url, headers: options.headers, data: options.data }); window.__translationFinish = options; return { abort() {} }; };
  });
  const button = page.locator('#log0 .translate');
  const original = await page.locator('#log0 p').innerText();
  for (const response of [{ status: 403 }, { status: 503 }, { status: 200, responseText: '<html>Fehler</html>' },
    { status: 200, responseText: '{"translations":[]}' }, { status: 200, responseText: '{"translations":[{"text":5,"detected_source_language":"EN"}]}' }, 'onerror', 'ontimeout', 'onabort']) {
    await button.click();
    await page.evaluate(response => typeof response === 'string' ? window.__translationFinish[response]() : window.__translationFinish.onload(response), response);
    assert.equal(await page.locator('#log0 p').innerText(), original, 'Fehler erhält Originalnachricht.');
    assert(!(await button.evaluate(node => node.classList.contains('translateActive'))), 'Fehler lässt erneuten Start zu.');
    assert(!(await page.locator('#toast-container').innerText()).includes('synthetic-translation-key'), 'Kein API-Schlüssel in Hinweisen.');
  }
  await button.click(); await button.click();
  assert.equal(await page.evaluate(() => window.__translationRequests.length), 9, 'Laufende Übersetzung wird nicht doppelt angefordert.');
  const request = await page.evaluate(() => window.__translationRequests.at(-1));
  assert.equal(request.method, 'POST'); assert.equal(request.url, 'https://api-free.deepl.com/v2/translate');
  assert.equal(request.headers.Authorization, 'DeepL-Auth-Key synthetic-translation-key');
  const payload = JSON.parse(request.data); assert.equal(payload.target_lang, 'DE'); assert(payload.text[0].includes('Hello & welcome'));
  const result = '<img src=x onerror="window.__translationMarkup=true"> Hallo & willkommen';
  await page.evaluate(text => window.__translationFinish.onload({ status: 200, responseText: JSON.stringify({ translations: [{ detected_source_language: 'EN', text }] }) }), result);
  assert((await page.locator('#log0 p').innerText()).includes(result));
  assert((await page.locator('#log0 p').innerText()).includes('Hello & welcome'));
  assert.equal(await page.locator('#log0 p img').count(), 0); assert(!(await page.evaluate(() => window.__translationMarkup)));
  await button.click(); assert.equal(await page.evaluate(() => window.__translationRequests.length), 9, 'Erfolgreiche Übersetzung wird nicht erneut gesendet.');
  passed.push('Paket 8 / A-04,Q-40: optionale Übersetzung mit synthetischem Schlüssel und nachgebildetem POST; 403/503, kaputte/leere Antworten, Transportfehler, Zeitlimit und Abbruch erhalten Original und erlauben Wiederholen; keine Schlüsselanzeige, HTML-Ausführung oder Doppelanfrage.');
}
