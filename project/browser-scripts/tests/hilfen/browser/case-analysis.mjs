import assert from 'node:assert/strict';
import { createCaseAnalysis } from '../../../src/case-analysis.mjs';
import { join } from 'node:path';

export async function checkCaseAnalysisInBrowser({ fixture, shell, passed, browser, output }) {
  const create = (file, url, html, options = {}) => fixture(file, url, html, { ...options, now: '2026-11-17T12:00:00+01:00' });
  const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
  const mail = 'grüße+&$@example.invalid', nick = 'PrüfNickÄ';
  const searchLink = (kind, page = 0) => 'ac_search.pl?domain=knuddels.de&mode=search&' + (kind === 'own' ? 'involvednick=' + encodeURIComponent(nick) : 'involvedemail=' + encodeURIComponent(mail)) + '&involvementtype=3&types=77&page=' + page;
  function profile(name, email = mail, reporter = false, note = '') {
    return '<hr><div><div style="width:140px"><b>' + (reporter ? 'Melder(in)' : 'Gemeldete(r)') + ':</b></div><div><a href="' + escape(searchLink('own').replace(encodeURIComponent(nick), encodeURIComponent(name))) + '"><span style="color: ' + (reporter ? '#060' : '#900') + '">' + escape(name) + '</span></a></div>'
      + '<p><b>E-Mail:</b> <a href="' + escape(searchLink('email').replace(encodeURIComponent(mail), encodeURIComponent(email))) + '">' + escape(email) + '</a></p>'
      + '<div>Info:</div><div>29 Jahre, männlich, 123 Minuten (Registriert: 01.01.2010, 12:00), Admin</div>' + note + '</div><hr>';
  }
  function report(id, name, { date = '01.02.2026', type = 'Extremistische Aussage melden', state = 'Schuldig', email = mail, merge = '', tagged = false, delay = 0 } = {}) {
    return { delay, body: shell('<h3>Typ: ' + type + '</h3><div>Wann:</div><div>' + date + ', 12:00</div>'
      + profile('MelderMitGleicherMail', mail, true)
      + profile(name, email, false, tagged ? '<div class="admincomments">[AET] Gesperrt - MS: *' + id + '</div>' : '')
      + '<p>' + escape(name) + ': ' + state + '</p>'
      + (merge ? '<p>Zusammengefasst mit <a href="ac_viewcase.pl?id=' + merge + '">Meldung ' + merge + '</a></p>' : '')) };
  }
  const responses = {}, ownIds = [], allIds = [];
  const add = (id, name = nick, options = {}) => {
    responses['case:' + id] = report(id, name, options); allIds.push(id); if (name === nick) ownIds.push(id);
  };
  for (const id of [1, 2, 3]) add(id);
  for (let i = 0; i < 15; i++) add(i + 10, nick, { date: '01.01.' + (2010 + i) });
  for (const id of [30, 31, 32]) add(id, 'BeispielZweitnick');
  add(33, 'BeispielDrittnick', { type: 'Profilbilder melden', tagged: true });
  for (let i = 0; i < 4; i++) add(34 + i, 'UnauffälligerNick ' + i, { type: 'Beleidigung melden', state: 'Unschuldig' });
  add(40, 'AndereAdresse', { email: 'andere@example.invalid' });
  add(50, 'BeispielZweitnick', { merge: '31' });
  for (let i = 60; i < 95; i++) add(i, nick, { type: 'Beleidigung melden', state: 'Unschuldig' });
  function searchPages(kind, ids) {
    const count = Math.ceil(ids.length / 25);
    for (let page = 0; page < count; page++) responses[`search:${kind}:${page}`] = { body: shell('<h3>Suchergebnis</h3>'
      + '<p>Seite ' + (page + 1) + ' von ' + count + '</p><table><tr><th>Meldung</th></tr>'
      + ids.slice(page * 25, (page + 1) * 25).map(id => '<tr><td><a class="blind" href="ac_viewcase.pl?id=' + id + '">Meldung ' + id + '</a></td></tr>').join('') + '</table>'
      + Array.from({ length: count }, (_, i) => '<a href="' + escape(searchLink(kind, i)) + '">' + (i + 1) + '</a>').join('')) };
  }
  searchPages('own', ownIds); searchPages('email', allIds);
  const current = shell('<h3>Gemeldet: <span style="color: #900">' + nick + '</span></h3><h3>Typ: Extremistische Aussage melden</h3>'
    + '<div class="memberWrapper reportInfo"><div>Gemeldete(r):</div><div>' + nick + '</div></div>'
    + '<div>Wann:</div><div>17.11.2026, 12:00</div>' + profile(nick)
    + '<form><div id="judgementInputsDiv"></div><textarea id="comment" name="comment"></textarea><input type="checkbox" id="sanction_reprimand"><input type="button" value="Eingaben übernehmen"></form>');
  const admin = await create('extended_admincall.js', 'https://fixture.knuddels.de/ac/ac_viewcase.pl?id=900', current, { responses });
  await admin.page.locator('#commonTexts').click();
  await admin.page.locator('#warnDropDownCommon a', { hasText: /^Ableismus$/ }).click();
  try {
    await admin.page.waitForFunction(() => document.querySelector('#comment').value.includes('4. in 2026'), null, { timeout: 10000 });
  } catch (error) {
    const diagnosis = await admin.page.evaluate(() => ({ comment: document.querySelector('#comment').value.slice(0, 1200), requests: window.__gmRequests.length }));
    throw new Error('Synthetische Jahreszählung fehlgeschlagen: ' + JSON.stringify(diagnosis), { cause: error });
  }
  const comment = await admin.page.locator('#comment').inputValue();
  assert(comment.includes('15 Vorverstöße des Nicks vor aktuellem Jahr'));
  assert(comment.includes('BeispielZweitnick (3 Verstöße)'));
  assert(comment.includes('BeispielDrittnick (1 Verstoß)'));
  assert(comment.includes('4 Nicks ohne AE-Verstöße.'));
  assert(!comment.includes('MelderMitGleicherMail'));
  assert(!comment.includes('AndereAdresse'));
  await admin.page.locator('#comment').evaluate(element => { element.scrollTop = 0; });
  await admin.page.locator('#comment').screenshot({ path: join(output, 'admincall-ae-auswertung.png') });
  const requests = await admin.page.evaluate(() => window.__gmRequests);
  assert(requests.filter(link => /ac_(?:view|edit)case/.test(link)).length > 50);
  assert((await admin.page.evaluate(() => window.__gmMaximum)) <= 4);
  for (const link of requests.filter(link => /ac_search/.test(link))) {
    const query = new URL(link).searchParams;
    assert.equal(query.get('types'), '77');
    assert.equal(query.get('involvementtype'), '3');
    if (query.has('involvedemail')) assert.equal(query.get('involvedemail'), mail);
  }
  passed.push('Gemeinsame Suche im vollständigen Admincall: über 50 Details, alle Suchseiten, 4. in 2026, 15 ältere Vorverstöße, getrennte positive andere Nicks und vier aggregierte Nullfälle.');

  const forwardHtml = current.replace(/<form>[\s\S]*?<\/form>/, '<form><select name="team"><option value="aet">AET</option></select><textarea name="comment"></textarea><button type="button">Weiterleiten</button></form>');
  for (const theme of ['Dark', 'Light']) {
    const forward = await create('extended_admincall.js', 'https://fixture.knuddels.de/ac/ac_viewcase.pl?id=900', forwardHtml,
      { responses, initialStorage: { 'admincall.settings.reportStyle': theme } });
    const select = forward.page.locator('.ae-topic-select');
    await select.selectOption({ label: 'Ableismus' });
    await forward.page.waitForFunction(() => document.querySelector('textarea[name="comment"]').value.includes('4. in 2026'));
    const details = await forward.page.locator('textarea[name="comment"]').inputValue();
    assert(details.includes('15 Vorverstöße des Nicks vor aktuellem Jahr'));
    assert(details.includes('BeispielZweitnick (3 Verstöße)'));
    assert(!details.includes('Nicht möglich - keine E-Mail'));
    assert.equal(await forward.page.locator('.warning-message').count(), 0);
    assert.deepEqual(await forward.page.evaluate(() => window.__copied), []);
    assert.equal(await select.evaluate(e => getComputedStyle(e).backgroundColor), theme === 'Dark' ? 'rgb(28, 28, 28)' : 'rgb(255, 255, 255)');
    assert.equal(await select.evaluate(e => getComputedStyle(e).textAlign), 'center');
    assert.equal(await select.locator('optgroup').first().evaluate(e => getComputedStyle(e).color), 'rgb(175, 142, 232)');
    await forward.inject();
    assert.equal(await forward.page.locator('.ae-topic-select').count(), 1);
    assert.equal(await select.evaluate(e => getComputedStyle(e).backgroundColor), theme === 'Dark' ? 'rgb(28, 28, 28)' : 'rgb(255, 255, 255)', 'Auch nach erneutem Start bleibt die Themenauswahl im gewählten Theme.');
    assert.equal(await forward.page.locator('textarea[name="comment"]').inputValue(), details);
    await forward.page.screenshot({ path: join(output, 'native-forwarding-' + theme.toLowerCase() + '.png'), fullPage: true });
  }
  passed.push('Weiterleitung in Hell/Dunkel: Kopfzusammenfassung erzeugt kein Doppelprofil; Jahreszählung und E-Mail-Auswertung bleiben nach Umfärbung/Neustart erhalten; native Themenauswahl mit Theme und mittigen Gruppen, ohne Nachricht oder Kopie.');

  const uncertainResponses = { ...responses, 'search:own:0': { status: 503 } };
  for (const mode of ['review', 'forward']) {
    const uncertain = await create('extended_admincall.js', 'https://fixture.knuddels.de/ac/ac_viewcase.pl?id=900',
      mode === 'review' ? current : forwardHtml, { responses: uncertainResponses });
    if (mode === 'review') {
      await uncertain.page.locator('#commonTexts').click();
      await uncertain.page.locator('#warnDropDownCommon a', { hasText: /^Ableismus$/ }).click();
    } else await uncertain.page.locator('.ae-topic-select').selectOption({ label: 'Ableismus' });
    await uncertain.page.waitForFunction(() => window.__gmRequests.length > 0 && window.__gmActive === 0
      && !document.querySelector('textarea[name="comment"]').value.includes('Vorgeschichte wird geprüft'));
    const comment = await uncertain.page.locator('textarea[name="comment"]').inputValue();
    assert(comment.includes('[JAHRESNUMMER]. in 2026'));
    assert(!comment.includes('Vorverstöße des Nicks vor aktuellem Jahr'), 'Ohne verlässliche Jahresnummer entfällt die gesamte Vorjahreszeile.');
    assert(!comment.includes('[NICHT VOLLSTÄNDIG ERMITTELT]'));
    assert.deepEqual(await uncertain.page.evaluate(() => window.__copied), []);
    const oldDraft = comment.replace('[JAHRESNUMMER]. in 2026', '[JAHRESNUMMER]. in 2026\n\n[NICHT VOLLSTÄNDIG ERMITTELT] Vorverstöße des Nicks vor aktuellem Jahr')
      + '\nEigene geprüfte Ergänzung';
    await uncertain.page.locator('textarea[name="comment"]').fill(oldDraft);
    if (mode === 'review') {
      await uncertain.page.locator('#commonTexts').click();
      await uncertain.page.locator('#warnDropDownCommon a', { hasText: /^Rassismus$/ }).click();
    } else await uncertain.page.locator('.ae-topic-select').selectOption({ label: 'Rassismus' });
    const restored = await uncertain.page.locator('textarea[name="comment"]').inputValue();
    assert(!restored.includes('[NICHT VOLLSTÄNDIG ERMITTELT]'));
    assert(!restored.includes('Vorverstöße des Nicks vor aktuellem Jahr'));
    assert(restored.endsWith('Eigene geprüfte Ergänzung'));
  }
  passed.push('Unvollständige Nicksuche: Bewertung und Weiterleitung behalten die offene Jahresnummer, lassen aber die Vorjahreszeile vollständig weg; keine erfundene Null und keine Kopie.');

  // Native Admincomments stehen unterhalb der E-Mail im zugeordneten Profil.
  // Mehrere Maßnahmen mit derselben MS-Referenz müssen lesbar erhalten bleiben.
  const adminNotes = '<div><b>Admincomments:</b><br><br>'
    + '<div>PrüfAdmin: (14.06.2026, 22:24:30) [AntiExtreme] [Admin]<br>(50 Tage) gesperrt! (bis 03.08.2026) | Beleidigung / Provokation | 6. AE-relevanter Verstoß | Meldesystem | *101</div>'
    + '<div>PrüfAdmin: (13.06.2025, 21:29:38) [AntiExtreme] [Profile]<br>ClearReadme! | Profilverstoß gegen Knigge | Meldesystem | *102</div>'
    + '<div>PrüfAdmin: (13.06.2025, 21:27:31) [AntiExtreme] [Admin]<br>(5 Tage) gesperrt! | Diskriminierung | Meldesystem | *102</div>'
    + '<div>PrüfAdmin: (17.11.2026, 12:00:00) [AntiExtreme] Aktueller Eintrag | *900</div>'
    + '<div>PrüfAdmin: (01.03.2025, 12:00:00) [Admin] Spam | *103</div></div>';
  const linkedAdminNotes = adminNotes.replace(/\*(\d+)/g, '<a href="ac_viewcase.pl?id=$1">*$1</a>');
  const localHtml = current.replace(profile(nick), profile('FremderMelder', mail, true, linkedAdminNotes.replaceAll('ClearReadme!', 'Fremde Maßnahme')) + profile(nick, mail, false, linkedAdminNotes));
  for (const mode of ['review', 'forward']) {
    const html = mode === 'review' ? localHtml : localHtml.replace(/<form>[\s\S]*?<\/form>/, '<form><select name="team"><option value="aet">AET</option></select><textarea name="comment"></textarea><button type="button">Weiterleiten</button></form>');
    const local = await create('extended_admincall.js', 'https://fixture.knuddels.de/ac/ac_viewcase.pl?id=900', html, {
      responses: { 'search:own:0': { status: 503, delay: 250 }, 'search:email:0': { status: 503 }, 'case:101': { status: 404 }, 'case:102': { status: 404 } }
    });
    if (mode === 'review') {
      await local.page.locator('#commonTexts').click();
      await local.page.locator('#warnDropDownCommon a', { hasText: /^Ableismus$/ }).click();
    } else await local.page.locator('.ae-topic-select').selectOption({ label: 'Ableismus' });
    const area = local.page.locator('textarea[name="comment"]');
    assert((await area.inputValue()).includes('ClearReadme!'), 'Sichtbare Maßnahmen stehen schon vor Abschluss der Suche im Kommentar.');
    await local.page.waitForFunction(() => window.__gmRequests.length >= 4 && window.__gmActive === 0);
    const value = await area.inputValue();
    assert(value.includes('Aus den angezeigten Admin Comments:'));
    assert(value.includes('- PrüfAdmin: (14.06.2026) (50 Tage) gesperrt! | Beleidigung / Provokation | 6. AE-relevanter Verstoß | Meldesystem | *101'));
    assert(!/22:24|\[AntiExtreme\]|\[Profile\]|bis 03\.08/.test(value), 'Kompakte Einträge lassen Uhrzeit, Teams und Ablaufdatum weg.');
    for (const expected of ['(50 Tage) gesperrt!', 'ClearReadme!', '(5 Tage) gesperrt!', '*101', '*102']) assert(value.includes(expected));
    for (const excluded of ['Fremde Maßnahme', 'Aktueller Eintrag', '[Admin] Spam', 'Vorgeschichte nicht vollständig ermittelt.']) assert(!value.includes(excluded));
    assert(value.includes('[JAHRESNUMMER]. in 2026'));
    assert(!value.includes('Vorverstöße des Nicks vor aktuellem Jahr'));
    assert.deepEqual(await local.page.evaluate(() => window.__copied), []);
    await area.screenshot({ path: join(output, 'admincall-admincomments-' + mode + '.png') });
    await area.fill(value.replace('ClearReadme!', 'Eigene geprüfte Maßnahme'));
    await local.inject();
    assert((await area.inputValue()).includes('Eigene geprüfte Maßnahme'), 'Neuinitialisierung erhält die manuelle Vorgeschichte.');
  }
  passed.push('Sichtbare AE-Admincomments des Gemeldeten erscheinen sofort und bleiben bei Such-/Detailfehlern in Bewertung und Weiterleitung erhalten; mehrere Maßnahmen je Meldung, fremder Melder, aktuelle Referenz, Nicht-AE und manuelle Ergänzungen geprüft. Keine Zählung aus Maßnahmendaten.');

  const partialResponses = { ...responses,
    'search:email:0': { body: shell('<h3>Suchergebnis</h3><p>Seite 1 von 2</p><table><tr><th>Meldung</th></tr><tr><td><a class="blind" href="ac_viewcase.pl?id=34">34</a></td></tr></table><a href="' + escape(searchLink('email', 1)) + '">Weiter</a>') },
    'search:email:1': { status: 503, body: 'Nicht verfügbar' } };
  const partial = await create('extended_admincall.js', 'https://fixture.knuddels.de/ac/ac_viewcase.pl?id=900', current, { responses: partialResponses });
  await partial.page.locator('#commonTexts').click();
  await partial.page.locator('#warnDropDownCommon a', { hasText: /^Ableismus$/ }).click();
  await partial.page.waitForFunction(() => document.querySelector('#comment').value.includes('4. in 2026'));
  const incomplete = await partial.page.locator('#comment').inputValue();
  assert(incomplete.includes('Negativ - E-Mail vorhanden'));
  assert(!incomplete.includes('Nick ohne AE-Verstöße') && !incomplete.includes('Nicks ohne AE-Verstöße'), 'Ein unvollständiger Abgleich erfindet keine geprüften Nullfälle.');
  assert(!incomplete.includes('UnauffälligerNick'));
  const withoutEmail = await create('extended_admincall.js', 'https://fixture.knuddels.de/ac/ac_viewcase.pl?id=900', current.replaceAll(profile(nick), profile(nick, '')), { responses });
  await withoutEmail.page.locator('#commonTexts').click();
  await withoutEmail.page.locator('#warnDropDownCommon a', { hasText: /^Ableismus$/ }).click();
  await withoutEmail.page.waitForFunction(() => document.querySelector('#comment').value.includes('4. in 2026'));
  assert((await withoutEmail.page.locator('#comment').inputValue()).includes('Nicht möglich - keine E-Mail'));
  assert(!(await withoutEmail.page.evaluate(() => window.__gmRequests)).some(link => /involvedemail=/.test(link)));
  passed.push('Unvollständige E-Mail-Suche bleibt intern ein Teilfehler und erzeugt keine sicheren Nullfälle; eigene Jahreszählung funktioniert auch ohne E-Mail unabhängig davon.');

  // Derselbe echte HTML-Parser muss auch beim eigenständigen EMS den roten
  // Gemeldeten finden, wenn der grüne Melder dieselbe E-Mail besitzt.
  const emsHtml = responses['search:email:0'].body.replace('<h3>Suchergebnis</h3>', '<input id="involvedemail" value="' + escape(mail) + '"><h3>Suchergebnis</h3>');
  const ems = await create('Extended_EMS.js', 'https://fixture.knuddels.de/ac/' + searchLink('email'), emsHtml, { responses });
  await ems.page.waitForFunction(() => document.querySelector('.nick18')?.textContent.includes('BeispielZweitnick'));
  assert.match(await ems.page.locator('.nick18').innerText(), /^BeispielZweitnick\nStatus:/);
  assert(!((await ems.page.locator('.nick18').innerText()).includes('Melder')));
  await ems.page.waitForFunction(() => document.querySelector('.ems-summary')?.dataset.state !== 'loading');
  const emsRequests = await ems.page.evaluate(() => window.__gmRequests);
  assert.equal(emsRequests.filter(link => /ac_search\.pl/.test(link)).length, 2, 'Die bereits geöffnete erste EMS-Seite wird um beide Folgeseiten ergänzt.');
  assert(emsRequests.filter(link => /ac_(?:view|edit)case/.test(link)).length > 50);
  passed.push('Eigenständiges EMS verwendet dieselbe Rollen-/E-Mail-Zuordnung und wählt bei gleicher Melder-E-Mail ausschließlich den Gemeldeten.');

  const delayedResponses = Object.fromEntries(Object.entries(responses).map(([key, value]) => [key, { ...value, delay: 25 }]));
  const delayed = await create('extended_admincall.js', 'https://fixture.knuddels.de/ac/ac_viewcase.pl?id=900', current, { responses: delayedResponses });
  await delayed.page.locator('#commonTexts').click();
  await delayed.page.locator('#warnDropDownCommon a', { hasText: /^Ableismus$/ }).click();
  const initial = await delayed.page.locator('#comment').inputValue();
  await delayed.page.locator('#comment').fill(initial.replace('Vorgeschichte wird geprüft …', 'Eigene korrigierte Vorgeschichte').replace('Ableismus\n\n', 'Ableismus & Gewaltandrohung\n\n') + '\nEigener Zusatz $& \\_');
  await delayed.page.waitForFunction(() => document.querySelector('#comment').value.includes('BeispielZweitnick (3 Verstöße)'));
  const amended = await delayed.page.locator('#comment').inputValue();
  assert(amended.includes('Eigene korrigierte Vorgeschichte'));
  assert(amended.includes('Ableismus & Gewaltandrohung'));
  assert(amended.endsWith('Eigener Zusatz $& \\_'));
  passed.push('Verspätete Ergebnisse aktualisieren nur unveränderte automatische Datenfelder; eigene Vorgeschichte, Benennung und Ergänzungen bleiben erhalten.');

  const aborted = await create('extended_admincall.js', 'https://fixture.knuddels.de/ac/ac_viewcase.pl?id=900', current, { responses: delayedResponses });
  await aborted.page.locator('#commonTexts').click();
  await aborted.page.locator('#warnDropDownCommon a', { hasText: /^Ableismus$/ }).click();
  await aborted.page.evaluate(() => { history.pushState({}, '', 'ac_viewcase.pl?id=901'); dispatchEvent(new PopStateEvent('popstate')); document.querySelector('#comment').value = 'Neue Meldung unangetastet'; });
  await aborted.page.waitForTimeout(150);
  assert.equal(await aborted.page.locator('#comment').inputValue(), 'Neue Meldung unangetastet');
  assert((await aborted.page.evaluate(() => window.__gmAborted)) > 0);
  passed.push('Fallwechsel bricht alte Anfragen ab; veraltete Ergebnisse erscheinen nicht in der nächsten Meldung.');

  const isolated = await browser.newPage();
  try {
    await isolated.evaluate('window.caseParser = (' + createCaseAnalysis.toString() + ')()');
    const parsed = await isolated.evaluate(({ html }) => window.caseParser.parseCase(new DOMParser().parseFromString(html, 'text/html'), 'https://fixture.knuddels.de/ac/ac_viewcase.pl?id=33'), { html: responses['case:33'].body });
    assert.equal(parsed[0].participants[0].nick, 'BeispielDrittnick');
    assert.equal(parsed[0].participants[0].ae, true, 'AET-Maßnahme bleibt bei einem Profilfoto AE-relevant.');
    assert.equal(parsed[0].date.year, 2026, 'Datum stammt aus Wann, nicht aus der Registrierung.');
    const duplicateHeader = await isolated.evaluate(html => {
      const document = new DOMParser().parseFromString(html, 'text/html');
      const profiles = window.caseParser.readProfiles(document, 'https://fixture.knuddels.de/ac/ac_viewcase.pl?id=900');
      return { count: profiles.length, selected: window.caseParser.selectReported(profiles) };
    }, current);
    assert.equal(duplicateHeader.count, 1, 'Die Kopfzusammenfassung ist kein zweites Profil.');
    assert.equal(duplicateHeader.selected.nick, nick);
    assert.equal(duplicateHeader.selected.email, mail);
    const nativeMerged = shell('<h3>Meldung 1/2: (101)</h3><h3>Typ: Extremistische Aussage melden</h3><div>Wann:</div><div>31.12.2025</div>'
      + profile('Nick  Mit (Klammer)&$§') + '<p>Nick  Mit (Klammer)&amp;$§: Schuldig</p>'
      + '<h3>Meldung 2/2: (102)</h3><h3>Typ: Profilbilder melden</h3><div>Wann:</div><div>01.01.2026</div>'
      + profile('AndererNick') + '<p>AndererNick: Unschuldig</p>');
    const mergedParts = await isolated.evaluate(html => window.caseParser.parseCase(new DOMParser().parseFromString(html, 'text/html'), 'https://fixture.knuddels.de/ac/ac_viewcase.pl?id=100'), nativeMerged);
    assert.equal(mergedParts.length, 2);
    assert.equal(mergedParts[0].participants[0].nick, 'Nick  Mit (Klammer)&$§');
    assert.equal(mergedParts[0].participants[0].judgement, 'justified');
    assert.equal(mergedParts[1].participants[0].judgement, 'unjustified');
    assert.equal(mergedParts[0].date.year, 2025);
    assert.equal(mergedParts[1].date.year, 2026);
    assert(mergedParts[0].mergedIds.includes('102'));
    const uncoloredParts = await isolated.evaluate(html => window.caseParser.parseCase(new DOMParser().parseFromString(html, 'text/html'), 'https://fixture.knuddels.de/ac/ac_viewcase.pl?id=100'), nativeMerged.replaceAll('style="color: #900"', 'style=""'));
    assert.equal(uncoloredParts[0].participants[0].nick, 'Nick  Mit (Klammer)&$§', 'Auch ohne Nickfarbe bleiben innere Leerzeichen und Sonderzeichen erhalten.');
    const indexed = nativeMerged.replace('<p>Nick  Mit (Klammer)&amp;$§: Schuldig</p>', '').replace('<p>AndererNick: Unschuldig</p>', '').replace('</div></div><div id="footer">',
      '<form><select name="judgeculpritnick0"><option value="1" selected>Berechtigt</option></select><select name="judgeculpritnick1"><option value="2" selected>Unberechtigt</option></select><select name="judgeaccusernick0"><option value="1">Schuldig</option></select></form></div></div><div id="footer">');
    const indexedParts = await isolated.evaluate(html => window.caseParser.parseCase(new DOMParser().parseFromString(html, 'text/html'), 'https://fixture.knuddels.de/ac/ac_viewcase.pl?id=100'), indexed);
    assert.equal(indexedParts[0].participants[0].judgement, 'justified');
    assert.equal(indexedParts[1].participants[0].judgement, 'unjustified');
    const sameColor = responses['case:30'].body.replace('color: #060', 'color: #900');
    const coloredParts = await isolated.evaluate(html => window.caseParser.parseCase(new DOMParser().parseFromString(html, 'text/html'), 'https://fixture.knuddels.de/ac/ac_viewcase.pl?id=30'), sameColor);
    assert.deepEqual(coloredParts[0].participants.map(person => person.nick), ['BeispielZweitnick'], 'Explizite Rollen haben Vorrang vor einer zufällig gleichen Nickfarbe.');
    const quoted = report(80, 'Zweitnick', { state: 'Offen' }).body.replace('</div></div><div id="footer">', '<div><b>Admincomments:</b><div>Zweitnick: Schuldig</div></div><p>Meldungen bisher: <a href="ac_viewcase.pl?id=81">Extremistische Aussage melden - schuldig (zsgf.)</a></p></div></div><div id="footer">');
    const disputed = await isolated.evaluate(html => window.caseParser.parseCase(new DOMParser().parseFromString(html, 'text/html'), 'https://fixture.knuddels.de/ac/ac_viewcase.pl?id=80'), quoted);
    assert.equal(disputed[0].participants[0].judgement, 'unknown', 'Ein zitierter alter Kommentar ersetzt keine Beteiligtenbewertung.');
    assert(!disputed[0].mergedIds.includes('81'), 'Frühere zsgf.-Treffer werden nicht mit dem aktuellen Fall vereinigt.');
    await assert.rejects(isolated.evaluate(() => window.caseParser.parseSearch(new DOMParser().parseFromString('<div id="content"><input type="password"></div>', 'text/html'), 'https://fixture.knuddels.de/ac/ac_search.pl?page=0')), /Suchergebnisseite/);
  } finally { await isolated.close(); }
}
