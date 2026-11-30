import assert from 'node:assert/strict';

// Künstliche Zeilen im sichtbaren Aufbau: Nick fett, Aussage, darunter Zeit und Channel.
const line = (id, nick, text, time = '20:28:02', extra = '', inner = '') => `<p id="${id}" ${extra}><span><b>${nick} :</b></span> ${text}${inner}<br><span style="font-size:11px">29.11.2026, ${time} Uhr, Abgesendet im Channel: <b>Prüfchannel</b></span></p>`;
const flat = (id, nick, text) => `<p id="${id}" class="hilite"><b>${nick} :</b> ${text}<br>29.11.2026, 20:40:00 Uhr, Abgesendet im Channel: <b>Prüfchannel</b></p>`;
const profile = (nick, role = 'Gemeldete(r)', color = '#900') => `<hr><div><div style="width:140px"><b>${role}:</b></div><div><span style="color: ${color}">${nick}</span></div><p><b>E-Mail:</b> x@example.invalid</p><div>Info:</div><div>29 Jahre</div></div><hr>`;
const log = (lines, id = 0) => `<h3>Gemeldete Inhalte</h3><div class="log" id="log${id}"><div class="content-type-section">${lines}</div></div>`;
const form = '<div id="hideifclosed"><form onsubmit="return false"><select id="typechange"><option>a</option></select><div id="judgementInputsDiv"><select name="judgement"><option value="0">-</option><option value="1">b</option></select></div><select name="judgeculpritnick0"><option value="0">-</option><option value="1">s</option></select><textarea id="comment" name="comment"></textarea><input type="checkbox" id="sanction_reprimand" name="sanction_reprimand"><label for="sanction_reprimand">Verwarnung</label><input id="apply" type="submit" value="Eingaben übernehmen"></form></div>';
const standardLines = [
  line('bs1', 'Max', 'Erste künstliche Aussage', '19:31:05', 'class="hilite"'),
  line('other', 'Anna', 'Max ist hier', '19:38:00', 'class="hilite"'),
  line('plain', 'Max', 'Nicht hervorgehoben', '19:38:30'),
  line('similar', 'Maximilian', 'Ich bin ein anderer', '19:39:00'),
  line('james', 'James', 'Systemhinweis', '19:39:30'),
  line('bs2', 'MAX', 'Noch eine Aussage', '19:40:59', 'class="hilite"'),
  line('dup1', 'Max', 'Gleich', '19:41:01', 'class="hilite"'), line('dup2', 'Max', 'Gleich', '19:41:40', 'class="hilite"'),
  line('special', 'Max', 'A_b °E° # § "x"', '19:42:00', 'class="hilite"'),
  line('quote', 'Max', 'Eigene Antwort', '19:43:00', 'class="hilite"', ' / [Zitierte Nachricht von Anna] Fremder Text'),
  line('link', 'Max', 'Siehe <a href="#ziel" id="anchor">Link</a>', '19:44:00'), flat('flat', 'Max', 'Andere Verschachtelung'),
  '<p id="profileLine"><span>Profil-Text</span> Inhalt</p>'
].join('');

const heading = '_*Verstoß dieser Meldung*_\n';
// Übernommene Zeilen stehen immer unter genau einer Überschrift; der Rest wird ohne sie verglichen.
const bare = text => { assert(text.split(heading).length <= 2, 'Die Überschrift erscheint höchstens einmal.'); if (/\n29\.11\.2026, \d\d:\d\d Uhr/.test(text)) assert(text.includes(heading), 'Übernommene Zeilen stehen unter der Überschrift.'); return text.replace(heading, ''); };

export async function checkReportQuotes({ fixture, shell, passed, output }) {
  const create = (content, options = {}, type = 'Aussage melden') => fixture('extended_admincall.js', 'https://fixture.knuddels.de/ac/ac_viewcase.pl?id=1234567890',
    shell(`<h3>Typ: ${type}</h3>` + content).replace('Meldung 4242', 'Meldung 1234567890'), options);
  const page = (await create(profile('Max') + log(standardLines) + form)).page;
  const value = async () => bare(await page.locator('#comment').inputValue());
  const take = async id => { await page.locator('#' + id).scrollIntoViewIfNeeded(); const box = await page.locator('#' + id + ' b').first().boundingBox(); await page.mouse.dblclick(box.x + 4, box.y + box.height / 2); };
  const marked = () => page.locator('.case-quote-taken').evaluateAll(nodes => nodes.map(node => node.id));
  const block = (text, time, red = true) => (red ? '°R°' + text + '°r°' : text) + '\n29.11.2026, ' + time + ' Uhr';

  await page.evaluate(() => { window.__inputs = 0; document.querySelector('#comment').addEventListener('input', () => window.__inputs++); });
  const scrolled = async action => { const before = await page.evaluate(() => [scrollX, scrollY]); await action(); assert.deepEqual(await page.evaluate(() => [scrollX, scrollY]), before); };
  await take('bs2'); await scrolled(() => take('bs2')); assert.equal(await value(), '');
  await take('bs2'); await take('bs1'); await take('other');
  assert.equal(await value(), [block('Max: Erste künstliche Aussage', '19:31'), block('Anna: Max ist hier', '19:38'), block('MAX: Noch eine Aussage', '19:40')].join('\n\n'));
  assert.deepEqual(await marked(), ['bs1', 'other', 'bs2']);
  assert.equal(await page.evaluate(() => window.__inputs), 5);
  assert.notEqual(await page.evaluate(() => document.activeElement?.id), 'comment', 'Kein Fokuswechsel in den Kommentar.');
  assert.equal(await page.evaluate(() => getSelection().toString()), '', 'Die Wortmarkierung ist aufgehoben.');
  await page.getByText('3 Zeilen übernommen').first().waitFor();
  assert.equal(await page.locator('.modern-toast', { hasText: 'übernommen' }).count(), 1, 'Hinweise stapeln sich nicht.');
  passed.push('Protokollübernahme: Reihenfolge, hilite entscheidet unabhängig vom Verfasser, Datum neutral ohne Sekunden und Channel, Anzahl, kein Scrollen oder Fokuswechsel.');

  await take('similar'); await take('james'); await take('plain');
  assert((await value()).includes(block('Max: Nicht hervorgehoben', '19:38', false)), 'Auch der Gemeldete bleibt ohne hilite neutral.');
  assert((await value()).includes(block('Maximilian: Ich bin ein anderer', '19:39', false)) && (await value()).includes(block('James: Systemhinweis', '19:39', false)));
  await page.locator('#comment').fill(''); await page.waitForTimeout(150); assert.deepEqual(await marked(), []);
  await take('dup2'); assert.deepEqual(await marked(), ['dup2']); await take('dup1'); assert.deepEqual(await marked(), ['dup1', 'dup2']);
  await take('dup2'); assert.deepEqual(await marked(), ['dup1']); assert.equal(await value(), block('Max: Gleich', '19:41'));
  await page.locator('#comment').fill((await page.locator('#comment').inputValue()).replace('Gleich', 'Geändert')); await page.waitForTimeout(150);
  assert.deepEqual(await marked(), []);
  const changed = await value(); await take('dup1'); assert.equal(await value(), changed);
  await page.getByText('wurde im Kommentar verändert').first().waitFor();
  passed.push('Protokollübernahme: Zeilen ohne hilite neutral, auch vom Gemeldeten und James; gleichlautende Zeilen getrennt, Markierung folgt dem Text, veränderte Zeile bleibt stehen.');

  await page.locator('#comment').fill('Eigener Text'); await page.waitForTimeout(120);
  await take('special'); assert.equal(await value(), 'Eigener Text\n\n' + block('Max: A_b °E° # § "x"', '19:42'));
  await page.getByText('Formatierung prüfen').first().waitFor();
  await page.locator('#comment').fill(''); await page.waitForTimeout(120);
  await take('quote'); assert.equal(await value(), block('Max: Eigene Antwort', '19:43')); await take('quote');
  await take('flat'); assert.equal(await value(), block('Max: Andere Verschachtelung', '20:40')); await take('flat');
  await page.locator('#profileLine').scrollIntoViewIfNeeded(); await page.locator('#profileLine span').first().dblclick(); assert((await page.evaluate(() => getSelection().toString())).length > 0, 'Profilinhalte bleiben von Hand markierbar.'); await page.getByText('Profilinhalte werden nicht übernommen').first().waitFor(); assert.equal(await value(), '');
  passed.push('Protokollübernahme: vorhandener Text, Sonderzeichen unverändert mit Hinweis, Zitat ohne Fremdtext, andere Verschachtelung, Profilinhalte ausgenommen.');

  await page.locator('#anchor').dblclick(); assert.equal(await value(), '');
  await page.locator('#bs1').scrollIntoViewIfNeeded();
  let box = await page.locator('#bs1 b').first().boundingBox();
  await page.mouse.click(box.x + 4, box.y + 4); assert.equal(await value(), '');
  await page.waitForTimeout(600); await page.mouse.click(box.x + 4, box.y + box.height / 2, { clickCount: 3 });
  assert.equal(await value(), block('Max: Erste künstliche Aussage', '19:31'), 'Dreifachklick schaltet nur einmal um.');
  await take('bs1'); assert.equal(await value(), '');
  await page.waitForTimeout(600); await page.locator('#similar').scrollIntoViewIfNeeded(); box = await page.locator('#similar b').first().boundingBox();
  await page.mouse.move(box.x + 1, box.y + 5); await page.mouse.down(); await page.mouse.move(box.x + 50, box.y + 5, { steps: 4 }); await page.mouse.up();
  assert((await page.evaluate(() => getSelection().toString())).length > 0, 'Ziehen markiert weiterhin.'); assert.equal(await value(), '');
  assert.notEqual(await page.locator('#bs1').evaluate(node => getComputedStyle(node).userSelect), 'none');
  await page.evaluate(html => document.querySelector('#log0 .content-type-section').insertAdjacentHTML('beforeend', html), line('late', 'Max', 'Nachgeladen', '20:50:00', 'class="hilite"'));
  await take('late'); assert.equal(await value(), block('Max: Nachgeladen', '20:50'));
  await page.locator('#late').evaluate((node, html) => { node.outerHTML = html; }, line('late', 'Max', 'Nachgeladen', '20:50:00', 'class="hilite"')); await page.waitForTimeout(200);
  assert.deepEqual(await marked(), ['late'], 'Eine ersetzte Zeile behält die Markierung.');
  assert.equal(await value(), block('Max: Nachgeladen', '20:50'));
  passed.push('Protokollübernahme: Ziehen, Einzel- und Dreifachklick, Links sowie nachgeladene und ersetzte Zeilen.');

  await page.waitForTimeout(700); await page.reload();
  const restored = (await create(profile('Max') + log(standardLines) + form)).page;
  await restored.locator('#bs1 b').first().dblclick(); await restored.waitForTimeout(700);
  const saved = await restored.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith('acDraft')));
  assert.equal(saved.length, 1); assert(saved[0][1].includes('Erste künstliche Aussage'));
  const other = (await create(profile('Max') + log(standardLines) + form.replace('name="comment"></textarea>', 'name="comment">' + block('Max: Erste künstliche Aussage', '19:31') + '</textarea>'))).page;
  await other.waitForFunction(() => document.querySelector('#bs1.case-quote-taken'));
  await other.locator('#bs1 b').first().dblclick(); assert.equal(await other.locator('#comment').inputValue(), '', 'Auch ohne vorherigen Klick entfernbar.');
  passed.push('Protokollübernahme: Entwurf wird gesichert, vorhandener Text wird nach Neuladen erkannt und markiert.');

  const ae = (await create(profile('Max') + log(standardLines) + form, {}, 'Extremistische Aussage melden')).page;
  await ae.locator('#commonTexts').dispatchEvent('click'); await ae.locator('#warnDropDownCommon a', { hasText: /^Rassismus$/ }).click();
  const template = await ae.locator('#comment').inputValue();
  assert(template.includes('_*Verstoß dieser Meldung*_\n') && !template.includes('°E°'));
  await ae.locator('#bs1 b').first().dblclick();
  assert((await ae.locator('#comment').inputValue()).includes('_*Verstoß dieser Meldung*_\n' + block('Max: Erste künstliche Aussage', '19:31') + '\n\n_*Zusammenfassung / Benennung*_\nRassismus'));
  await ae.waitForTimeout(600); await ae.locator('#bs1 b').first().dblclick();
  assert.equal(await ae.locator('#comment').inputValue(), template, 'Entfernen stellt die AE-Vorlage wieder her.');
  const old = template.replace(/_\*([^*]+)\*_/g, '°E°_*$1*_°r°');
  await ae.locator('#comment').fill(old); await ae.waitForTimeout(600); await ae.locator('#bs1 b').first().dblclick();
  assert((await ae.locator('#comment').inputValue()).includes('°E°_*Verstoß dieser Meldung*_°r°\n' + block('Max: Erste künstliche Aussage', '19:31') + '\n\n°E°_*Zusammenfassung'));
  await ae.waitForTimeout(600); await ae.locator('#commonTexts').dispatchEvent('click'); await ae.locator('#warnDropDownCommon a', { hasText: /^Ableismus$/ }).click(); await ae.waitForTimeout(150);
  assert.equal(await ae.locator('#bs1.case-quote-taken').count(), 1, 'Die Markierung übersteht den Themenwechsel.');
  passed.push('Protokollübernahme: AE-Abschnitt in neuer fetter und alter farbiger Form, vollständiges Entfernen und Themenwechsel.');

  const hidden = (await create(profile('Max') + log(standardLines) + form.replace('id="hideifclosed"', 'id="hideifclosed" style="display:none"'))).page;
  await hidden.locator('#bs1 b').first().dblclick(); await hidden.getByText('Bitte zuerst das Kommentarfeld').first().waitFor();
  assert.equal(await hidden.locator('#comment').inputValue(), '');
  const unknown = (await create(log(line('u', 'Max', 'Ohne Profil', '20:28:02', 'class="hilite"') + '<p id="bare" class="hilite">Nur Text</p>') + form)).page;
  await unknown.locator('#u b').first().dblclick(); assert.equal(bare(await unknown.locator('#comment').inputValue()), block('Max: Ohne Profil', '20:28'));
  await unknown.waitForTimeout(600); await unknown.locator('#bare').dblclick();
  assert((bare(await unknown.locator('#comment').inputValue())).endsWith('\n\n°R°Nur Text°r°'), 'Fehlendes wird nicht ergänzt.');
  const several = (await create(profile('Max') + profile('Moritz') + log(line('m', 'Max', 'Mehrere', '20:28:02', 'class="hilite"') + line('n', 'Moritz', 'Neutral')) + form)).page;
  await several.locator('#m b').first().dblclick(); assert.equal(bare(await several.locator('#comment').inputValue()), block('Max: Mehrere', '20:28'));
  await several.waitForTimeout(600); await several.locator('#n b').first().dblclick();
  assert((bare(await several.locator('#comment').inputValue())).endsWith(block('Moritz: Neutral', '20:28', false)));
  await several.locator('.highlightLog').fill('Neutral'); await several.waitForTimeout(250); await several.waitForTimeout(600);
  assert.equal(await several.locator('.case-quote-taken').count(), 2, 'Gesuchter Text ändert weder Wortlaut noch Markierung.');
  await several.locator('#n').evaluate(node => node.classList.add('hilite', 'bsf'));
  await several.locator('#n b').first().dblclick(); await several.waitForTimeout(600); await several.locator('#n b').first().dblclick();
  assert((bare(await several.locator('#comment').inputValue())).endsWith(block('Moritz: Neutral', '20:28', false)), 'Spätere Klassen haben keinen Einfluss.');
  const parts = (await create(`<div data-case-id="11">${profile('Max')}${log(line('p1', 'Max', 'Teil eins', '20:28:02', 'class="hilite"') + line('p2', 'Moritz', 'Fremd'))}</div><div data-case-id="12">${profile('Moritz')}${log(line('p3', 'Moritz', 'Teil zwei', '20:28:02', 'class="hilite"'), 1)}</div>` + form)).page;
  for (const id of ['p3', 'p2', 'p1']) { await parts.locator('#' + id + ' b').first().dblclick(); await parts.waitForTimeout(50); }
  assert.equal(bare(await parts.locator('#comment').inputValue()), [block('Max: Teil eins', '20:28'), block('Moritz: Fremd', '20:28', false), block('Moritz: Teil zwei', '20:28')].join('\n\n'));
  passed.push('Protokollübernahme: geschlossenes Feld, fehlende Angaben, mehrere Gemeldete und gesuchter Text ohne Einfluss, mehrere Protokolle in Reihenfolge.');

  const translated = (await create(profile('Max') + log(line('t', 'Max', 'Hello there', '20:28:02', 'class="hilite"')) + form, { initialStorage: { 'admincall.settings.enableDeeplTranslation': 'ja', 'admincall.settings.enableDeeplTranslationRow': 'ja' } })).page;
  await translated.waitForSelector('#t .translate');
  await translated.locator('#t .translate').dblclick(); assert.equal(bare(await translated.locator('#comment').inputValue()), '');
  await translated.locator('#t').evaluate(node => { node.querySelector('span').after(document.createTextNode('Hallo [')); node.lastElementChild.before(document.createTextNode(' (EN)]')); });
  await translated.waitForTimeout(600); await translated.locator('#t b').first().dblclick();
  assert.equal(bare(await translated.locator('#comment').inputValue()), block('Max: Hello there', '20:28'));
  passed.push('Protokollübernahme: Übersetzen-Knopf löst nichts aus, übersetzte Zeile liefert den Originaltext.');

  const macro = (await create(profile('Max') + log(standardLines) + form)).page;
  await macro.locator('#commonTexts').dispatchEvent('click'); await macro.locator('#warnDropDownCommon a', { hasText: /^Fremdseitenwerbung$/ }).click();
  await macro.locator('#bs1 b').first().dblclick(); await macro.locator('#apply').click();
  const dialog = macro.locator('.acPromptConfirm'); if (await dialog.count()) await dialog.click();
  await macro.waitForFunction(() => window.__copied.length === 1);
  const command = (await macro.evaluate(() => window.__copied))[0];
  assert.match(command, /^\/macro warn:Max\|Fremdseitenwerbung - VW - MS: \*1\.234\.567\.890\|Hey, es gab eine Meldung/);
  assert(!command.includes('°R°') && !command.includes('Erste künstliche'));
  passed.push('Protokollübernahme: /macro warn enthält weiterhin weder Zitat noch Farbe und bleibt unverändert.');

  const plain = (await create(profile('Max') + log(line('a1', 'Max', 'Eins', '20:28:02', 'class="hilite"') + line('a2', 'Anna', 'Zwei')) + form, {}, 'Spam melden')).page, plainValue = () => plain.locator('#comment').inputValue();
  const plainTake = async id => { await plain.locator('#' + id + ' b').first().dblclick(); await plain.waitForTimeout(600); };
  await plainTake('a2'); await plainTake('a1');
  const lines = [block('Max: Eins', '20:28'), block('Anna: Zwei', '20:28', false)].join('\n\n');
  assert.equal(await plainValue(), heading + lines);
  await plainTake('a1'); await plainTake('a2'); assert.equal(await plainValue(), '', 'Mit der letzten Zeile verschwindet die Überschrift.');
  await plain.locator('#comment').fill('#\n_Sanktion:_ Künstlich\n#'); await plainTake('a1');
  assert.equal(await plainValue(), '#\n_Sanktion:_ Künstlich\n#\n\n' + heading + block('Max: Eins', '20:28'));
  await plainTake('a1'); assert.equal(await plainValue(), '#\n_Sanktion:_ Künstlich\n#', 'Eigener Text bleibt vollständig.');
  await plain.locator('#comment').fill(heading + 'Eigene Notiz\n\n_*Folge*_\nBleibt'); await plainTake('a2'); await plainTake('a1');
  assert.equal(await plainValue(), heading + 'Eigene Notiz\n\n' + lines + '\n\n_*Folge*_\nBleibt', 'Vorhandener Abschnitt endet an der nächsten Überschrift.');
  await plainTake('a1'); await plainTake('a2'); assert.equal(await plainValue(), heading + 'Eigene Notiz\n\n_*Folge*_\nBleibt');
  passed.push('Protokollübernahme: jede Meldungsart erhält den Abschnitt „Verstoß dieser Meldung“, eigener Text und weitere Überschriften bleiben.');

  const meta = '<br><span>29.11.2026, 20:28:15 Uhr, Online-Channels (Absender --&gt; Empfänger): <b>Prüfchannel</b> --&gt; <b>Prüfchannel</b></span>';
  const flatMeta = '<br>29.11.2026, 20:28:15 Uhr, Online-Channels (Absender --&gt; Empfänger): <b>Prüfchannel</b> --&gt; <b>Prüfchannel</b>';
  const direct = [['<span><b>Max Muster33 (direkt an Anna):</b></span> Hallo  du'], ['<b>Max Muster33 (direkt an Anna)</b>: Hallo  du'], ['<b>Max Muster33</b> (direkt an Anna): Hallo  du'], ['<b>Max Muster33 (direkt an <span>Anna</span>): </b>Hallo  du', flatMeta]];
  const privatePage = (await create(profile('Max Muster33') + log(direct.map(([html, end], index) => '<p id="d' + index + '" class="hilite">' + html + (end || meta) + '</p>').join('') + '<p id="multi"><b>Anna (direkt an Max Muster33):</b> Erste Zeile ?<br>Zweite Zeile' + meta + '</p>') + form)).page;
  for (const index of direct.keys()) {
    await privatePage.locator('#comment').fill(''); await privatePage.waitForTimeout(600); await privatePage.locator('#d' + index + ' b').first().dblclick();
    assert.equal(await privatePage.locator('#comment').inputValue(), heading + block('Max Muster33 (direkt an Anna): Hallo  du', '20:28'), 'Privatnachricht, Aufbau ' + index);
  }
  await privatePage.locator('#comment').fill(''); await privatePage.waitForTimeout(600); await privatePage.locator('#multi b').first().dblclick();
  assert.equal(await privatePage.locator('#comment').inputValue(), heading + block('Anna (direkt an Max Muster33): Erste Zeile ?\nZweite Zeile', '20:28', false));
  await privatePage.waitForTimeout(600); await privatePage.locator('#multi b').first().dblclick(); assert.equal(await privatePage.locator('#comment').inputValue(), '');
  passed.push('Protokollübernahme: Privatnachrichten mit „direkt an“, mehrzeilige Aussagen und Online-Channels ohne Sekunden und Channel.');

  const counted = (await create(profile('Max') + log(line('c1', 'Max', 'Eins', '20:28:02', 'class="hilite" onclick="window.__native=(window.__native||0)+1"') + line('c2', 'Anna', 'Zwei')) + form)).page;
  await counted.evaluate(() => { for (const type of ['click', 'dblclick', 'mousedown']) document.addEventListener(type, event => event.stopImmediatePropagation(), true); });
  const press = async (id, counts, dx = 0) => { await counted.locator('#' + id).scrollIntoViewIfNeeded(); const box = await counted.locator('#' + id + ' b').first().boundingBox(); await counted.mouse.move(box.x + 4 + dx, box.y + 6); for (const clickCount of counts) { await counted.mouse.down({ clickCount }); await counted.mouse.up({ clickCount }); } await counted.waitForTimeout(750); };
  const countedValue = () => counted.locator('#comment').inputValue();
  await counted.locator('#c1[title]').waitFor();
  assert.equal(await counted.locator('#c1').getAttribute('title'), 'Doppelklick übernimmt die Zeile in den Kommentar');
  for (const counts of [[1, 1], [1, 2], [2, 3], [1, 3], [3, 3], [3, 4], [1, 2, 3], [1, 2, 3, 4], [1, 1, 1]]) {
    await press('c1', counts); assert.equal(await countedValue(), heading + block('Max: Eins', '20:28'), 'Klickzähler ' + counts);
    await press('c1', counts); assert.equal(await countedValue(), '', 'Klickzähler ' + counts + ' entfernt');
  }
  await press('c1', [1]); await press('c1', [1]); assert.equal(await countedValue(), '', 'Zwei langsame Einzelklicks übernehmen nichts.');
  await counted.locator('#c1').evaluate(node => { node.click(); node.click(); }); assert.equal(await countedValue(), '');
  await counted.evaluate(() => document.documentElement.setAttribute('data-polaroid-quotes', 'andere'));
  await press('c2', [1, 2]); assert.equal(await countedValue(), '', 'Eine abgelöste Instanz schaltet nicht mit um.');
  passed.push('Protokollübernahme: unabhängig vom Klickzähler, von gestoppten Seitenereignissen und eigenen Zeilenereignissen; mehrfacher Scriptstart schaltet nur einmal um.');

  const forwardForm = '<form id="forward" onsubmit="return false"><select name="team"><option value="0">Keine Weiterleitung</option><option value="ae">AntiExtreme</option></select><textarea id="forwardComment" name="comment"></textarea><input id="forwardApply" type="submit" value="Meldung weiterleiten"></form>';
  const forwardLog = profile('Max') + log(line('f1', 'Max', 'Eins', '20:28:02', 'class="hilite"') + line('f2', 'Anna', 'Zwei') + line('f3', 'Max', 'Drei', '20:28:02', 'class="hilite"'));
  const forward = (await create(forwardLog + forwardForm, {}, 'Extremistische Aussage melden')).page, forwardValue = async () => bare(await forward.locator('#forwardComment').inputValue()), forwardRaw = () => forward.locator('#forwardComment').inputValue();
  const forwardTake = async (view, id) => { await view.locator('#' + id + ' b').first().dblclick(); await view.waitForTimeout(600); };
  await forwardTake(forward, 'f3'); await forwardTake(forward, 'f1');
  assert.equal(await forwardValue(), [block('Max: Eins', '20:28'), block('Max: Drei', '20:28')].join('\n\n'), 'Auch ohne AE-Thema unter der Überschrift.');
  await forwardTake(forward, 'f1'); await forwardTake(forward, 'f3'); assert.equal(await forwardValue(), '');
  await forward.locator('.ae-topic-select').selectOption({ label: 'Ableismus' });
  await forwardTake(forward, 'f2'); await forwardTake(forward, 'f1');
  const violation = (await forwardRaw()).match(/_\*Verstoß dieser Meldung\*_([\s\S]*?)_\*Zusammenfassung \/ Benennung\*_\nAbleismus/);
  assert.equal(violation[1].trim(), [block('Max: Eins', '20:28'), block('Anna: Zwei', '20:28', false)].join('\n\n'));
  assert.deepEqual(await forward.locator('.case-quote-taken').evaluateAll(nodes => nodes.map(node => node.id)), ['f1', 'f2']);
  await forward.waitForTimeout(700);
  assert((await forward.evaluate(() => Object.entries(localStorage).find(([key]) => key.startsWith('acDraft_') && key.endsWith('_weiterleitung'))?.[1] || '')).includes('Max: Eins'), 'Eigener Weiterleitungsentwurf.');
  await forwardTake(forward, 'f2'); assert(!(await forwardValue()).includes('Anna: Zwei'));
  assert.deepEqual(await forward.evaluate(() => window.__copied), []);
  passed.push('Protokollübernahme: Weiterleitung mit und ohne AE-Thema, Reihenfolge, Markierung, Entfernen und eigener Entwurf ohne Kopie.');

  const both = (await create(forwardLog + form + forwardForm)).page;
  await forwardTake(both, 'f1');
  assert.equal(bare(await both.locator('#comment').inputValue()), block('Max: Eins', '20:28')); assert.equal(bare(await both.locator('#forwardComment').inputValue()), '');
  await both.locator('select[name="team"]').selectOption('ae'); await both.waitForTimeout(150);
  assert.equal(await both.locator('.case-quote-taken').count(), 0, 'Die Markierung gehört zum zuletzt benutzten Formular.');
  await forwardTake(both, 'f1');
  assert.equal(bare(await both.locator('#forwardComment').inputValue()), block('Max: Eins', '20:28')); assert.equal(bare(await both.locator('#comment').inputValue()), block('Max: Eins', '20:28'));
  await both.locator('#comment').click(); await both.waitForTimeout(150); await forwardTake(both, 'f1');
  assert.equal(bare(await both.locator('#comment').inputValue()), ''); assert.equal(bare(await both.locator('#forwardComment').inputValue()), block('Max: Eins', '20:28'));
  const two = (await create(forwardLog + forwardForm + forwardForm.replaceAll('forward', 'second'))).page;
  await forwardTake(two, 'f1'); await two.getByText('Mehrere Kommentarfelder sind offen').first().waitFor();
  assert.equal(await two.locator('#forwardComment').inputValue(), '');
  passed.push('Protokollübernahme: Bewertung und Weiterleitung gleichzeitig offen, zuletzt benutztes Formular zählt, unklare Felder nur Hinweis.');

  const example = (await create(profile('Max') + log(line('x1', 'Max', 'Erste künstliche Aussage', '19:31:05', 'class="hilite"') + line('x2', 'Anna', 'Künstliche Antwort', '19:32:10') + line('x3', 'Max', 'Zweite künstliche Aussage', '19:33:40', 'class="hilite"') + line('x4', 'Anna', 'Weitere Zeile', '19:34:00')) + form)).page;
  for (const id of ['x3', 'x1', 'x2']) { await example.locator('#' + id + ' b').first().dblclick(); await example.waitForTimeout(600); }
  await example.locator('#comment').scrollIntoViewIfNeeded();
  const top = await example.locator('#log0').boundingBox(), end = await example.locator('#comment').boundingBox();
  await example.screenshot({ path: output + '/admincall-protokollzeilen.png', fullPage: true, clip: await example.evaluate(([a, b]) => ({ x: 130, y: Math.max(0, a.y + scrollY - 60), width: 1150, height: b.y + Math.min(b.height, 200) - a.y + 70 }), [top, end]) });

  const shadows = new Set();
  for (const mode of ['Light', 'Dark']) {
    const view = (await create(profile('Max') + log(standardLines) + form, { initialStorage: { 'admincall.settings.reportStyle': mode } })).page;
    await view.locator('#bs1 b').first().dblclick();
    shadows.add(await view.locator('#bs1').evaluate(node => getComputedStyle(node).boxShadow));
  }
  assert(shadows.size === 2 && !shadows.has('none'));
  passed.push('Protokollübernahme: Markierung in Hell und Dunkel sichtbar.');
}
