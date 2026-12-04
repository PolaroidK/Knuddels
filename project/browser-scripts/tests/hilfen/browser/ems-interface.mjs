import assert from 'node:assert/strict';
import { join } from 'node:path';
import { distributionPath } from '../../../tools/build.mjs';

export async function checkEmsInterface({ fixture, shell, passed, output, jqueryui }) {
  const mail = 'grüße+&$@example.invalid';
  const names = ['Jörg', 'Älex&ß-Test_2', 'BeispielDrittnick', 'Team Nick  (alt)', 'Nick$§'];
  const headers = ['Meldenummer / Priorität', 'Meldungstyp', 'Gemeldeter Nick / Accountstatus', 'Geschlecht / Alter', 'Minuten / Registrierung', 'Gestartet', 'Bewertung / letzter Bearbeiter', 'Meldungsstatus'];
  const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
  const search = page => 'ac_search.pl?domain=knuddels.de&mode=search&involvedemail=' + encodeURIComponent(mail) + '&involvementtype=3&types=77&page=' + page;
  const row = id => '<tr><td><div title="CLOSED">✓</div><a class="blind" href="ac_viewcase.pl?id=' + id + '">' + id + '</a><br>Priorität: 5</td><td>Beleidigung melden</td>'
    + '<td><a class="native-handler" href="ac_search.pl?handler=PrüfAdmin">PrüfAdmin</a><br>Bewert.: berechtigt</td>'
    + '<td><span class="native-start">17.11.2026, 12:34</span><br><span class="native-status" style="color:green">Geschlossen</span></td></tr>';
  const nativeTable = ids => '<table id="nativeResults"><tr><th>Meldenummer / Priorität</th><th>Meldungstyp</th><th>Letzter Bearbeiter / Bewertung</th><th>Gestartet / Status</th></tr>' + ids.map(row).join('') + '</table>';
  const pageHtml = (page, count, ids, table = nativeTable(ids)) => shell('<input id="involvedemail" value="' + escape(mail) + '"><h3>Suchergebnis</h3><p>Seite ' + (page + 1) + ' von ' + count + '</p>'
    + table + '<div class="pagination">' + Array.from({ length: count }, (_, index) => '<a href="' + escape(search(index)) + '">' + (index + 1) + '</a>').join('') + '</div>');
  const profile = (name, info, reported = true, email = mail) => '<div class="memberWrapper"><b>' + (reported ? 'Gemeldete(r)' : 'Melder(in)') + ':</b><span style="color: #900">' + escape(name) + '</span>'
    + '<p><b>E-Mail:</b><a href="' + escape(search(0).replace(encodeURIComponent(mail), encodeURIComponent(email))) + '">' + escape(email) + '</a></p>'
    + (info === null ? '' : '<div>Info:</div><div>' + escape(info) + '</div>') + '</div>';
  const detail = (name, info = '40 Jahre, männlich, 12.345 Minuten (Registriert: 01.01.2010, 12:34), Stammi', extra = {}) => ({ delay: 120,
    body: shell('<h3>Typ: Beleidigung melden</h3>' + profile('Melder mit gleicher E-Mail', '20 Jahre, weiblich, Admin', false) + profile(name, info, true, extra.email || mail)), ...extra });
  const create = (html, responses) => fixture('Extended_EMS.js', 'https://fixture.knuddels.de/ac/' + search(0), html, { responses });
  const done = page => page.waitForFunction(() => ['complete', 'partial', 'error'].includes(document.querySelector('.ems-summary')?.dataset.state));
  const responses = {};
  for (let page = 0; page < 3; page++) responses['search:email:' + page] = { body: pageHtml(page, 3, Array.from({ length: 6 }, (_, i) => page * 6 + i + 1)), delay: 60 };
  for (let id = 1; id <= 18; id++) responses['case:' + id] = detail(id === 6 ? 'Jo\u0308rg' : names[(id - 1) % 5],
    '40 Jahre, ' + (id === 1 ? 'mÃ¤nnlich' : 'männlich') + ', 12.345 Minuten (Registriert: 01.01.2010, 12:34), ' + ['Stammi', 'Admin', 'Familymitglied', 'Ehrenmitglied', 'Mitglied'][(id - 1) % 5]);
  const full = await create(responses['search:email:0'].body, responses);
  assert.deepEqual(await full.page.locator('.ems-table th').allTextContents(), headers);
  assert.equal(await full.page.locator('.ems-summary').getAttribute('data-state'), 'loading');
  assert.match(await full.page.locator('.ems-summary').innerText(), /Bisher 0 Nicks erfasst – Auswertung läuft/);
  assert.match(await full.page.locator('.nick0').innerText(), /Wird geladen …/);
  await full.page.waitForFunction(() => document.querySelector('.ems-summary')?.dataset.state === 'loading' && /Bisher [1-9]\d* Nicks/.test(document.querySelector('.ems-summary').textContent));
  assert.equal(await full.page.locator('.ems-summary').getAttribute('data-state'), 'loading', 'Teilresultate bleiben vorläufig.');
  await done(full.page);
  assert.equal(await full.page.locator('.ems-summary').innerText(), 'Nicks: 5 · Meldungen: 18 · Seiten: 3 von 3 geprüft');
  assert.equal(await full.page.locator('.ems-summary').getAttribute('data-state'), 'complete');
  assert.deepEqual(await full.page.locator('.ems-table tr').evaluateAll(rows => rows.map(row => row.cells.length)), [8, 8, 8, 8, 8, 8, 8]);
  assert.equal(await full.page.locator('.nick0').innerText(), 'Jörg\nStatus: Stammi');
  assert.equal(await full.page.locator('.nick0 strong').evaluate(element => getComputedStyle(element).color), 'rgb(1, 223, 1)');
  const statusPalette = ['rgb(1, 223, 1)', 'rgb(254, 46, 46)', 'rgb(0, 128, 255)', 'rgb(1, 223, 1)'];
  for (const [index, expected] of statusPalette.entries()) {
    assert.equal(await full.page.locator('.nick' + index + ' .ems-account-status').evaluate(e=>getComputedStyle(e).color), expected);
    assert.equal(await full.page.locator('.nick' + index + ' .ems-profile-line').evaluate(e=>getComputedStyle(e).color),
      await full.page.locator('.nick' + index).evaluate(e=>getComputedStyle(e).color), 'Status: behält die normale Schriftfarbe.');
  }
  assert.match(await full.page.locator('.gender0').innerText(), /männlich\n40 Jahre/);
  assert.match(await full.page.locator('.minutes0').innerText(), /Minuten: 12\.345\nRegistriert: 01\.01\.2010, 12:34/);
  const first = full.page.locator('.ems-table tr').nth(1);
  assert.match(await first.locator('[data-ems-column=number]').innerText(), /Priorität: 5/);
  assert.match(await first.locator('[data-ems-column=started]').innerText(), /17\.11\.2026, 12:34/);
  assert(!(await first.locator('[data-ems-column=started]').innerText()).includes('Geschlossen'));
  assert.equal(await first.locator('[data-ems-column=status]').innerText(), 'Geschlossen');
  assert.match(await first.locator('[data-ems-column=judgement]').innerText(), /PrüfAdmin\nBewert.: berechtigt/);
  assert.equal(await full.page.locator('.native-handler').count(), 6);
  const queried = await full.page.evaluate(() => window.__gmRequests);
  assert.equal(queried.filter(url => url.includes('ac_search.pl')).length, 2);
  assert.equal(queried.filter(url => url.includes('ac_viewcase.pl')).length, 18);
  assert((await full.page.evaluate(() => window.__gmMaximum)) <= 4);
  for (const url of queried.filter(url => url.includes('ac_search.pl'))) {
    assert.equal(new URL(url).searchParams.get('types'), '77');
    assert.equal(new URL(url).searchParams.get('involvementtype'), '3');
  }
  await full.page.screenshot({ path: join(output, 'ems-suchergebnisse.png'), fullPage: true });
  passed.push('Paket 4 / Q-21,24: acht deutsche Spalten aus der nativen Vierersuche; Start und Status getrennt, native Links und Priorität erhalten; fünf normalisierte Nicks in 18 Meldungen auf drei geprüften Seiten; Teilzahlen, Statusfarben und Profilbeschriftungen korrekt.');

  await full.inject();
  await done(full.page);
  assert.equal(await full.page.locator('.ems-table th').count(), 8);
  assert.equal(await full.page.locator('.ems-summary').count(), 1);
  assert.equal(await full.page.locator('#polaroid-ems-style').count(), 1);
  assert.equal(await full.page.locator('.ems-table-scroll').count(), 1);
  assert.deepEqual(await full.page.locator('.ems-table tr').evaluateAll(rows => rows.map(row => row.cells.length)), [8, 8, 8, 8, 8, 8, 8]);
  const priorNick = nativeTable([1]).replace('<tr><th>', '<tr><th>Nickname</th><th>').replace('<tr><td>', '<tr><td>Alter fremder Nick</td><td>');
  const existing = await create(pageHtml(0, 1, [1], priorNick), { 'case:1': detail('Jörg') });
  await done(existing.page);
  assert.equal(await existing.page.locator('.ems-table th').count(), 8);
  assert.equal(await existing.page.locator('.ems-table tr').nth(1).locator('td').count(), 8);
  assert.equal(await existing.page.locator('.nick0').innerText(), 'Jörg\nStatus: Stammi');
  assert.equal(await existing.page.locator('.ems-table a.blind').innerText(), '1');
  const legacyTable = nativeTable([1]).replace('Gestartet / Status</th></tr>', 'Gestartet / Status</th><th>Nick</th><th>Gender<br>Age</th><th>Minuten<br>Status / Reg</th></tr>')
    .replace('Geschlossen</span></td></tr>', 'Geschlossen</span></td><td>Alter Nick</td><td>Alt</td><td>Alt</td></tr>');
  const legacy = await create(pageHtml(0, 1, [1], legacyTable), { 'case:1': detail('Jörg') });
  await done(legacy.page);
  assert.equal(await legacy.page.locator('.ems-table th').count(), 8);
  assert.equal(await legacy.page.locator('.ems-table tr').nth(1).locator('td').count(), 8);
  assert.equal(await legacy.page.locator('.nick0').innerText(), 'Jörg\nStatus: Stammi');
  const unlinked = await create(pageHtml(0, 1, [], nativeTable([1]).replace('href="ac_viewcase.pl?id=1"', 'href="ac_viewcase.pl?id=ungültig"')), {});
  await done(unlinked.page);
  assert.equal(await unlinked.page.locator('.ems-table tr').nth(1).locator('td').count(), 8);
  assert.equal(await unlinked.page.locator('.nick0').innerText(), 'Nicht zuordenbar');
  assert.equal(await unlinked.page.locator('.ems-summary').getAttribute('data-state'), 'partial');
  passed.push('Paket 4 / Q-23: erneutes vollständiges Script und bereits vorhandene Nick-Spalte erzeugen genau acht richtig zugeordnete Zellen, einen Stil, einen Scrollbereich und eine Übersicht ohne Duplikate.');

  const badIds = [201, 202, 203, 204, 205, 206];
  const errors = await create(pageHtml(0, 1, badIds), {
    'case:201': { status: 503, delay: 150 },
    'case:202': { body: '<div id="content"><input type="password"></div>', delay: 150 },
    'case:203': { body: shell('<h3>Typ: Beleidigung melden</h3>' + profile('Nur Melder', '40 Jahre, männlich', false)), delay: 150 },
    'case:204': detail('Falsche E-Mail', undefined, { email: 'andere@example.invalid' }),
    'case:205': detail('Unvollständiges Profil', null),
    'case:206': detail('Bekannter Nick', undefined, { delay: 300 })
  });
  assert.equal(await errors.page.locator('.nick0').innerText(), 'Wird geladen …');
  await done(errors.page);
  assert.equal(await errors.page.locator('.nick0').innerText(), 'Abruf fehlgeschlagen');
  assert.equal(await errors.page.locator('.nick1').innerText(), 'Abruf fehlgeschlagen');
  assert.equal(await errors.page.locator('.nick2').innerText(), 'Nicht zuordenbar');
  assert.equal(await errors.page.locator('.nick3').innerText(), 'Nicht zuordenbar');
  assert.match(await errors.page.locator('.nick4').innerText(), /Unvollständiges Profil\nStatus: Nicht angegeben/);
  assert.match(await errors.page.locator('.gender4').innerText(), /Nicht angegeben\nAlter: Nicht angegeben/);
  assert.match(await errors.page.locator('.minutes4').innerText(), /Minuten: Nicht angegeben\nRegistriert: Nicht angegeben/);
  assert.equal(await errors.page.locator('.ems-summary').getAttribute('data-state'), 'partial');
  assert.match(await errors.page.locator('.ems-summary').innerText(), /Bisher 2 Nicks erfasst – Auswertung unvollständig/);
  assert.match(await errors.page.locator('.ems-summary').innerText(), /4 Meldungen nicht vollständig zugeordnet/);
  passed.push('Paket 4 / Q-22: Laden, HTTP-/Loginfehler, reine Meldertreffer und falsche E-Mail bleiben unterscheidbar; fehlende Einzelwerte liefern beschriftete Lücken; Teilfehler erzeugen keine fertige Nick-Gesamtzahl.');

  const missingPage = await create(responses['search:email:0'].body, { ...responses, 'search:email:2': { status: 403 } });
  await done(missingPage.page);
  assert.match(await missingPage.page.locator('.ems-summary').innerText(), /Auswertung unvollständig.*Seiten: 2 von 3 geprüft/);
  const empty = await create(pageHtml(0, 1, []), {});
  await done(empty.page);
  assert.equal(await empty.page.locator('.ems-summary').innerText(), 'Nicks: 0 · Meldungen: 0 · Seiten: 1 von 1 geprüft');
  passed.push('Paket 4 / S-08,09: verweigerte Folgeseite bleibt mit zwei von drei Seiten unvollständig; nur eine echte leere vollständig gelesene Suche ergibt null Nicks und Meldungen.');

  const delayed = await create(pageHtml(0, 1, [301]), { 'case:301': detail('Alte Suche', undefined, { delay: 350 }) });
  await delayed.page.waitForFunction(() => window.__gmActive === 1);
  await delayed.page.locator('#involvedemail').fill('neu@example.invalid');
  await delayed.page.locator('.nick0').evaluate(element => element.textContent = 'Neue Suche unangetastet');
  await delayed.page.waitForTimeout(400);
  assert.equal(await delayed.page.locator('.nick0').innerText(), 'Neue Suche unangetastet');
  assert.match(await delayed.page.locator('.ems-summary').innerText(), /Suche geändert/);
  assert.equal(await delayed.page.evaluate(() => window.__gmAborted), 1);
  const replaced = await create(pageHtml(0, 1, [401]), { 'case:401': detail('Alte Zeile', undefined, { delay: 350 }), 'case:402': detail('Neue Zeile') });
  await replaced.page.waitForFunction(() => window.__gmActive === 1);
  await replaced.page.locator('.ems-table a.blind').evaluate(element => { element.href = 'ac_viewcase.pl?id=402'; element.textContent = '402'; });
  await done(replaced.page);
  assert.match(await replaced.page.locator('.nick0').innerText(), /^Neue Zeile/);
  assert(!(await replaced.page.locator('.nick0').innerText()).includes('Alte Zeile'));
  const aborted = await create(pageHtml(0, 1, [501]), { 'case:501': detail('Späte Antwort', undefined, { delay: 350 }) });
  await aborted.page.waitForFunction(() => window.__gmActive === 1);
  await aborted.page.evaluate(() => { history.pushState({}, '', 'ac_search.pl?involvedemail=neu'); dispatchEvent(new PopStateEvent('popstate')); });
  await aborted.page.waitForTimeout(400);
  assert.equal(await aborted.page.locator('.nick0').innerText(), 'Auswertung abgebrochen');
  assert.equal(await aborted.page.evaluate(() => window.__gmActive), 0);
  const resumed = await create(pageHtml(0, 1, [601]), { 'case:601': detail('Wieder aufgenommener Nick', undefined, { delay: 250 }) });
  await resumed.page.waitForFunction(() => window.__gmActive === 1);
  await resumed.page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
  assert.equal(await resumed.page.evaluate(() => window.__gmActive), 0);
  await resumed.page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await done(resumed.page);
  assert.match(await resumed.page.locator('.nick0').innerText(), /^Wieder aufgenommener Nick/);
  assert.equal(await resumed.page.locator('.ems-table th').count(), 8);
  passed.push('Paket 4 / S-10: Eingabe-/Suchwechsel und geänderte Zeilenverweise brechen alte Anfragen ab; verspätete Daten erreichen weder die neue Suche noch die falsche Zeile.');

  // Der Suchnick ist bei „egal“, „Meldend“ und „Bearbeiter“ nicht der
  // Gemeldete. Ausschließlich künstliche, voneinander getrennte Identitäten.
  const involved = 'PrüfModeratorÄ ($&)';
  const nickSearch = (page, role = '0') => 'ac_search.pl?domain=knuddels.de&mode=search&involvednick=' + encodeURIComponent(involved)
    + '&involvementtype=' + role + '&state=2&types=77&page=' + page;
  const roleNames = { '0': 'egal', '1': 'Gemeldete(r)', '2': 'Meldend', '3': 'Gemeldete(r)', '4': 'Bearbeiter' };
  const nickPage = (page, count, ids, role = '0') => shell('<input id="involvednick" value="' + escape(involved) + '">'
    + '<select id="involvementtype" name="involvementtype">' + Object.entries(roleNames).map(([value, label]) => '<option value="' + value + '"'
      + (value === role ? ' selected' : '') + '>' + label + '</option>').join('') + '</select><input id="involvedemail" value="">'
    + '<h3>Suchergebnis</h3><p>Seite ' + (page + 1) + ' von ' + count + '</p>' + nativeTable(ids).replaceAll('PrüfAdmin', () => escape(role === '4' ? involved : 'PrüfBearbeiter'))
    + '<div class="pagination">' + Array.from({ length: count }, (_, index) => '<a href="' + escape(nickSearch(index, role)) + '">'
      + (index + 1) + '</a>').join('') + '</div>');
  const nickDetail = (name, reporter = involved, options = {}) => ({ body: shell('<h3>Typ: Aussage melden</h3>'
    + profile(reporter, '25 Jahre, weiblich, Admin', false)
    + profile(name, '40 Jahre, männlich, 12.345 Minuten (Registriert: 01.01.2010, 12:34), Stammi')), ...options });
  const nickResponses = {};
  const nickNames = ['Jörg', 'Team Nick  (alt)', 'DrittNick$§', 'Jo\u0308rg', 'Team Nick  (alt)', 'DrittNick$§'];
  for (let page = 0; page < 3; page++) nickResponses['search:own:' + page] = { body: nickPage(page, 3, [701 + page * 2, 702 + page * 2]) };
  nickNames.forEach((name, index) => { nickResponses['case:' + (701 + index)] = nickDetail(name); });
  const anyRole = await fixture('Extended_EMS.js', 'https://fixture.knuddels.de/ac/' + nickSearch(0), nickResponses['search:own:0'].body, { responses: nickResponses });
  await done(anyRole.page);
  assert.equal(await anyRole.page.locator('.ems-summary').innerText(), 'Nicks: 3 · Meldungen: 6 · Seiten: 3 von 3 geprüft');
  assert.equal(await anyRole.page.locator('.nick0').innerText(), 'Jörg\nStatus: Stammi');
  assert.equal(await anyRole.page.locator('.nick1 strong').innerText(), 'Team Nick  (alt)');
  assert.equal(await anyRole.page.locator('.gender0').innerText(), 'männlich\n40 Jahre');
  assert.match(await anyRole.page.locator('.minutes0').innerText(), /Minuten: 12\.345/);
  const nickRequests = await anyRole.page.evaluate(() => window.__gmRequests);
  for (const url of nickRequests.filter(url => url.includes('ac_search.pl'))) {
    assert.equal(new URL(url).searchParams.get('involvednick'), involved);
    assert.equal(new URL(url).searchParams.get('involvementtype'), '0');
    assert.equal(new URL(url).searchParams.get('types'), '77');
    assert.equal(new URL(url).searchParams.get('state'), '2');
  }
  assert((await anyRole.page.evaluate(() => window.__gmMaximum)) <= 4);
  await anyRole.page.screenshot({ path: join(output, 'ems-nicksuche-egal.png'), fullPage: true });
  for (const role of ['2', '4']) {
    const view = await fixture('Extended_EMS.js', 'https://fixture.knuddels.de/ac/' + nickSearch(0, role), nickPage(0, 1, [710], role), {
      responses: { 'case:710': nickDetail('TatsächlichGemeldeterÄ', role === '2' ? involved : 'AndererPrüfMelder') }
    });
    await done(view.page);
    assert.equal(await view.page.locator('.ems-summary').getAttribute('data-state'), 'complete', roleNames[role]);
    assert.equal(await view.page.locator('.nick0').innerText(), 'TatsächlichGemeldeterÄ\nStatus: Stammi', roleNames[role]);
    assert(!(await view.page.locator('.nick0').innerText()).includes(involved));
    await view.page.screenshot({ path: join(output, role === '2' ? 'ems-nicksuche-meldend.png' : 'ems-nicksuche-bearbeiter.png'), fullPage: true });
  }
  for (const role of ['1', '3']) {
    const strict = await fixture('Extended_EMS.js', 'https://fixture.knuddels.de/ac/' + nickSearch(0, role), nickPage(0, 1, [711, 712], role), {
      responses: { 'case:711': nickDetail('FalscherGemeldeter'), 'case:712': nickDetail(involved, 'AndererPrüfMelder') }
    });
    await done(strict.page);
    assert.equal(await strict.page.locator('.nick0').innerText(), 'Nicht zuordenbar');
    assert.equal(await strict.page.locator('.nick1 strong').innerText(), involved);
    assert.equal(await strict.page.locator('.ems-summary').getAttribute('data-state'), 'partial');
  }
  const ambiguousNick = await fixture('Extended_EMS.js', 'https://fixture.knuddels.de/ac/' + nickSearch(0), nickPage(0, 1, [713]), {
    responses: { 'case:713': { body: shell('<h3>Typ: Aussage melden</h3>' + profile('ErsterGemeldeter', '40 Jahre, männlich, Stammi')
      + profile('ZweiterGemeldeter', '30 Jahre, weiblich, Familymitglied')) } }
  });
  await done(ambiguousNick.page);
  assert.equal(await ambiguousNick.page.locator('.nick0').innerText(), 'Nicht zuordenbar');
  const roleChange = await fixture('Extended_EMS.js', 'https://fixture.knuddels.de/ac/' + nickSearch(0), nickPage(0, 1, [714]), {
    responses: { 'case:714': nickDetail('VeraltetesErgebnis', involved, { delay: 350 }) }
  });
  await roleChange.page.waitForFunction(() => window.__gmActive === 1);
  await roleChange.page.locator('#involvementtype').selectOption('4');
  await roleChange.page.locator('.nick0').evaluate(element => element.textContent = 'Geänderte Suchrolle unangetastet');
  await roleChange.page.waitForTimeout(400);
  assert.equal(await roleChange.page.locator('.nick0').innerText(), 'Geänderte Suchrolle unangetastet');
  assert.equal(await roleChange.page.evaluate(() => window.__gmAborted), 1);
  assert.match(await roleChange.page.locator('.ems-summary').innerText(), /Suche geändert/);
  passed.push('Nick-Suche mit egal, Meldend und Bearbeiter zeigt den tatsächlich Gemeldeten mit dessen Profildaten; drei Seiten, Unicode/innere Leerzeichen, unveränderte Suchfilter, rollenbezogener strikter Nick-Abgleich, Mehrdeutigkeit und Abbruch bei Rollenwechsel geprüft.');

  await full.page.addScriptTag({ path: jqueryui });
  await full.page.addScriptTag({ path: distributionPath('extended_admincall.js') });
  await full.page.waitForTimeout(100);
  assert.equal(await full.page.locator('.ems-table th').count(), 8);
  assert(await full.page.locator('#polaroid-ems-style').evaluate(element => element.textContent.includes('table.ems-table')));
  assert.equal(await full.page.locator('.nick0 .ems-account-status').evaluate(e=>getComputedStyle(e).color),'rgb(1, 223, 1)');
  assert.equal(await full.page.locator('.nick0 .ems-profile-line').evaluate(e=>getComputedStyle(e).color),'rgb(242, 242, 242)');
  await full.page.setViewportSize({ width: 390, height: 844 });
  assert(await full.page.locator('.ems-table-scroll').evaluate(element => element.scrollWidth > element.clientWidth));
  await full.page.locator('.ems-table-scroll').focus();
  await full.page.keyboard.press('ArrowRight');
  await full.page.waitForTimeout(100);
  assert(await full.page.locator('.ems-table-scroll').evaluate(element => element.scrollLeft > 0));
  assert(await full.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Schmale Seite läuft über: ' + JSON.stringify(await full.page.evaluate(() => Array.from(document.querySelectorAll('body *')).filter(element => element.getBoundingClientRect().right > innerWidth + 1 && !element.closest('table.ems-table')).map(element => ({ tag: element.tagName, id: element.id, class: element.className, right: element.getBoundingClientRect().right })).slice(0, 8))));
  await full.page.screenshot({ path: join(output, 'ems-suchergebnisse-schmal.png'), fullPage: true });
  passed.push('Paket 4 / Q-39, Regression: acht Spalten und eigenes EMS-Stylesheet bleiben auch nach Admincall-Initialisierung erhalten; schmale Ansicht scrollt per Tastatur innerhalb der Tabelle ohne Seitenüberlauf.');
}
