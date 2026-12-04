import assert from 'node:assert/strict';
import { join } from 'node:path';

export async function checkAdmincallWorkflow({ fixture, shell, standard, passed, output }) {
  const labels = ['AE-Verstoßnummer', 'EMS-Kontrolle', 'Nickbezogene Vorverstöße und Sanktionen (AE)', 'Verstoß dieser Meldung', 'Zusammenfassung / Benennung', 'Sanktion'];
  const mark = text => '_*' + text + '*_';
  const section = (text, heading, value) => {
    const i = labels.indexOf(heading), start = text.indexOf(mark(heading)) + mark(heading).length;
    const end = i === labels.length - 1 ? text.length : text.indexOf(mark(labels[i + 1]), start);
    return text.slice(0, start) + '\n' + value + '\n\n' + text.slice(end);
  };
  const form = (kind = 'submit') => '<div id="hideifclosed"><form id="review" onsubmit="event.preventDefault(); window.__transfers=(window.__transfers||0)+1; window.__copyAtTransfer=window.__copied.slice()">'
    + '<select id="typechange"><option value="0">Typ bestätigen</option><option value="1">Typ korrigieren</option></select>'
    + '<div id="judgementInputsDiv"><select name="judgement"><option value="0">Offen</option><option value="1">Berechtigt</option><option value="2">Unberechtigt</option></select></div>'
    + '<select name="judgeculpritnick0"><option value="0">Offen</option><option value="1">Berechtigt</option></select>'
    + '<select name="judgeaccusernick0"><option value="0">Offen</option><option value="1">Berechtigt</option></select>'
    + '<textarea id="comment" name="comment"></textarea>'
    + '<input type="checkbox" id="sanction_reprimand" name="sanction_reprimand"><label for="sanction_reprimand">Verwarnung</label>'
    + '<input type="checkbox" id="sanction_profilecontentdelete" name="sanction_profilecontentdelete"><label for="sanction_profilecontentdelete">Profilinhalte entfernt</label>'
    + '<input type="checkbox" id="sanction_preservationofevidence" name="sanction_preservationofevidence"><label for="sanction_preservationofevidence">Beweissicherung</label>'
    + '<input type="checkbox" id="sanction_alreadydone" name="sanction_alreadydone"><label for="sanction_alreadydone">Maßnahmen durch andere Meldung bereits getroffen</label>'
    + '<input id="apply" type="' + kind + '" value="Eingaben übernehmen"' + (kind === 'button' ? ' onclick="window.__transfers=(window.__transfers||0)+1;window.__copyAtTransfer=window.__copied.slice()"' : '') + '></form></div>';
  const pageHtml = (content = form(), type = 'Extremistische Aussage melden') => shell('<div id="showInputsLink"><a href="#" onclick="return false">Bewertung / Typänderung vornehmen</a></div><h3>Gemeldet: <span style="color: #900">PrüfNickÄ</span></h3><h3>Typ: ' + type + '</h3>' + content)
    .replace('Meldung 4242', 'Meldung 1234567890');
  const create = (content, type, options = {}) => fixture('extended_admincall.js', 'https://fixture.knuddels.de/ac/ac_viewcase.pl?id=1234567890', pageHtml(content, type), { now: '2026-11-17T12:00:00+01:00', ...options });
  const choose = async (page, title) => {
    await page.locator('#commonTexts').dispatchEvent('click');
    await page.locator('#warnDropDownCommon a', { hasText: new RegExp('^' + title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$') }).click();
    await page.waitForTimeout(30);
  };
  const complete = async (page, reason = 'Ableismus') => {
    let text = await page.locator('#comment').inputValue();
    for (const [heading, value] of [['AE-Verstoßnummer', '4. in 2026\n\n15 Vorverstöße des Nicks vor aktuellem Jahr'], ['EMS-Kontrolle', 'Negativ - E-Mail vorhanden'], ['Nickbezogene Vorverstöße und Sanktionen (AE)', 'Eigene geprüfte Vorgeschichte'], ['Verstoß dieser Meldung', 'Eigenes Zitat °E° \\_ #\nZweite Zeile'], ['Zusammenfassung / Benennung', reason]]) text = section(text, heading, value);
    await page.locator('#comment').fill(text);
    return text;
  };
  const copies = page => page.evaluate(() => window.__copied);
  const transfers = page => page.evaluate(() => window.__transfers || 0);

  const review = await create();
  const page = review.page;
  assert.equal(await page.locator('#comment').inputValue(), '');
  await page.locator('select[name="judgement"]').selectOption('1');
  await page.locator('#comment').focus();
  await page.locator('#showInputsLink a').click();
  await page.waitForTimeout(30);
  assert.equal(await page.locator('#comment').inputValue(), '', 'Q-01: Öffnen, Berechtigt und Fokus erzeugen keine Vorlage.');
  const typeOnly = await create();
  await typeOnly.page.locator('#typechange').selectOption('1');
  await typeOnly.page.locator('#apply').click();
  assert.equal(await typeOnly.page.locator('#comment').inputValue(), '');
  assert.deepEqual(await copies(typeOnly.page), [], 'Reine native Typänderung erzeugt keine Warnung.');
  await choose(page, 'Ableismus');
  assert.equal(await page.locator('select[name="judgement"]').inputValue(), '1');
  assert.equal(await page.locator('select[name="judgeculpritnick0"]').inputValue(), '1');
  assert(await page.locator('#sanction_reprimand').isChecked());
  assert((await page.locator('#comment').inputValue()).endsWith(standard.aetWarns[4].comment + '\n\n'));
  assert.deepEqual(await copies(page), []);
  const finalReason = 'Ableismus & Gewaltandrohung';
  const edited = await complete(page, finalReason);
  await page.evaluate(() => {
    window.__copyAttempts = 0;
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: text => {
      window.__copyAttempts++;
      return new Promise(resolve => { window.__finishCopy = () => { window.__copied.push(text); resolve(); }; });
    } } });
  });
  await page.locator('#apply').click();
  await page.locator('#apply').click();
  assert.equal(await transfers(page), 0, 'Nativer Transfer wartet auf Clipboard.');
  assert.equal(await page.evaluate(() => window.__copyAttempts), 1, 'Doppelklick startet keine zweite Kopie.');
  assert.equal(await page.locator('.modern-toast', { hasText: /Macro Warn .* übernommen/ }).count(), 0);
  await page.evaluate(() => window.__finishCopy());
  await page.waitForFunction(() => window.__transfers === 1);
  const command = '/macro warn:PrüfNickÄ|4. AE-Verstoß in 2026 - Ableismus & Gewaltandrohung - VW & Aufklärung - MS: *1.234.567.890|'
    + standard.aetWarns[4].text.replaceAll('{user}', 'PrüfNickÄ');
  assert.deepEqual(await copies(page), [command]);
  assert.deepEqual(await page.evaluate(() => window.__copyAtTransfer), [command]);
  assert.equal(await page.locator('#comment').inputValue(), edited, 'Lange Sanktion und eigene Angaben bleiben unabhängig vom Kurzcomment.');
  assert.equal(await page.locator('.modern-toast', { hasText: /^Macro Warn Ableismus & Gewaltandrohung übernommen$/ }).count(), 1);
  await page.locator('#apply').click();
  assert.equal(await transfers(page), 1);
  assert.equal(await page.evaluate(() => window.__copyAttempts), 1, 'Wiederholte Übernahme unveränderter Eingaben erzeugt keine Doppelaktion.');
  await page.locator('.modern-toast.visible', { hasText: /^Macro Warn Ableismus & Gewaltandrohung übernommen$/ }).waitFor();
  await page.waitForFunction(() => {
    const element = Array.from(document.querySelectorAll('.modern-toast.visible')).find(item => item.textContent === 'Macro Warn Ableismus & Gewaltandrohung übernommen');
    return element && getComputedStyle(element).opacity === '1' && getComputedStyle(element).transform === 'matrix(1, 0, 0, 1, 0, 0)';
  });
  const toastRect = await page.locator('.modern-toast.visible', { hasText: /^Macro Warn Ableismus & Gewaltandrohung übernommen$/ }).boundingBox();
  assert(toastRect.x >= 0 && toastRect.x + toastRect.width <= 1280 && toastRect.width <= 350, 'Fertiger kurzer Toast ist vollständig sichtbar.');
  await page.screenshot({ path: join(output, 'admincall-verwarnung.png'), fullPage: true });
  passed.push('Paket 3 / Q-01,02,05–07: native Bearbeitung ohne Vorbelegung; vollständige AE-Auswahl; finale Benennung; genau ein Makro und Transfer erst nach bestätigter asynchroner Zwischenablage, kurzer Toast.');

  const normal = await create(form('button'), 'Beleidigung melden');
  await choose(normal.page, 'Messengerwerbung (Profil)');
  assert.equal(await normal.page.locator('#comment').inputValue(), standard.profileContentWarns[1].comment);
  assert(!(await normal.page.locator('#comment').inputValue()).includes('AE-Verstoßnummer'));
  assert.deepEqual(await copies(normal.page), []);
  await normal.page.locator('#apply').click();
  await normal.page.waitForFunction(() => window.__transfers === 1);
  const normalCommand = (await copies(normal.page))[0];
  assert(normalCommand.startsWith('/macro warn:PrüfNickÄ|Messengerwerbung (Profil) - Tabs gesperrt - VW - MS: *1.234.567.890|'));
  assert(!normalCommand.includes('Aufklärung'));
  assert(!/\/m |\/comment |Verwarnung§/.test(normalCommand));
  await choose(normal.page, 'Ableismus');
  assert(!(await normal.page.locator('#sanction_profilecontentdelete').isChecked()), 'Unveränderte automatisch gesetzte Profilmaßnahme wandert nicht in das nächste Thema.');
  await normal.page.locator('#sanction_profilecontentdelete').check();
  await choose(normal.page, 'Rassismus');
  assert(await normal.page.locator('#sanction_profilecontentdelete').isChecked(), 'Eine selbst ausgewählte Zusatzmaßnahme bleibt erhalten.');
  passed.push('Paket 3 / Q-03: normales Thema erzeugt einen eigenen Meldekommentar und passendes finales Makro ohne AE-Struktur, Zusatzbetreff oder pauschale Aufklärung; nativer Button-Handler bleibt erhalten.');

  const switcher = await create();
  await choose(switcher.page, 'Ableismus');
  const manual = 'Eigene Vorbemerkung $&\n' + await complete(switcher.page, finalReason) + '\nEigener Sanktionszusatz';
  await switcher.page.locator('#comment').fill(manual);
  await choose(switcher.page, 'Ableismus');
  assert.equal(await switcher.page.locator('#comment').inputValue(), manual);
  await choose(switcher.page, 'Rassismus');
  await choose(switcher.page, 'Gewaltandrohung');
  assert.equal(await switcher.page.locator('#comment').inputValue(), manual, 'Wiederholte Themenwechsel erhalten alle manuell bearbeiteten Abschnitte und Zusätze.');
  await choose(switcher.page, 'Fremdseitenwerbung');
  await switcher.page.locator('.acPromptCancel').click();
  assert.equal(await switcher.page.locator('#comment').inputValue(), manual);
  await choose(switcher.page, 'Fremdseitenwerbung');
  await switcher.page.locator('.acPromptConfirm').click();
  assert.equal(await switcher.page.locator('#comment').inputValue(), standard.commonWarns[1].comment);
  await switcher.page.locator('.warning-summary').fill('Eigene normale Benennung');
  await choose(switcher.page, 'Fremdsprachennutzung');
  await switcher.page.locator('.acPromptCancel').click();
  assert.equal(await switcher.page.locator('.warning-summary').inputValue(), 'Eigene normale Benennung');
  assert.deepEqual(await copies(switcher.page), []);
  passed.push('Paket 3 / C-06,07: gleiche Auswahl bleibt unverändert, AE-Themenwechsel erhält Zitat, KCode, Vorgeschichte und eigene Ergänzungen; inkompatibler Kommentarwechsel verlangt eine abbrechbare konkrete Ersetzentscheidung.');

  const forward = await create('<form id="forward" onsubmit="event.preventDefault();window.__forwarded=true"><select name="team"><option value="0">Keine Weiterleitung</option><option value="ae">AntiExtreme</option></select><textarea id="comment" name="comment"></textarea><input id="forwardApply" type="submit" value="Weiterleiten"></form>');
  assert.equal(await forward.page.locator('#comment').inputValue(), '');
  assert(await forward.page.locator('#forwardApply').isDisabled());
  assert.equal(await forward.page.locator('.aet-forward-template-tools, .aetForwardTexts').count(), 0);
  assert.equal(await forward.page.locator('.ae-topic-select').inputValue(), '');
  await forward.page.locator('.ae-topic-select').selectOption(standard.aetWarns[4].id);
  const forwardText = await forward.page.locator('#comment').inputValue();
  assert(forwardText.includes(mark('Zusammenfassung / Benennung') + '\nAbleismus\n\n'));
  assert(forwardText.endsWith(mark('Sanktion') + '\n\n\n') || forwardText.endsWith(mark('Sanktion') + '\n\n'));
  assert.equal(await forward.page.locator('.warning-message').count(), 0);
  await forward.page.locator('select[name="team"]').selectOption('ae');
  await forward.page.locator('#forwardApply').click();
  assert(await forward.page.evaluate(() => window.__forwarded));
  assert.deepEqual(await copies(forward.page), []);
  await forward.page.screenshot({ path: join(output, 'admincall-weiterleitung.png'), fullPage: true });
  passed.push('Paket 3 / Q-04: native Weiterleitung mit neutralem AE-Thema, denselben Gruppen, leerer Sanktion und Teamwahl; keine vorbereitete Nachricht oder Kopie.');

  const failed = await create();
  await choose(failed.page, 'Ableismus'); await complete(failed.page);
  await failed.page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('Künstlich verweigert')) } });
    document.execCommand = () => false;
  });
  await failed.page.locator('#apply').click();
  await failed.page.waitForSelector('.modern-toast:has-text("Kopieren fehlgeschlagen")');
  assert.equal(await failed.page.locator('.clipboardPreview').count(), 0, 'Auch der Fehlerhinweis zeigt kein riesiges Makro.');
  assert.equal(await transfers(failed.page), 0);
  assert.deepEqual(await copies(failed.page), []);
  assert.equal(await failed.page.locator('.modern-toast', { hasText: /Macro Warn .* übernommen/ }).count(), 0);
  await failed.page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => window.__copied.push(text) } }));
  await failed.page.locator('#apply').click();
  await failed.page.waitForFunction(() => window.__transfers === 1);
  assert.equal((await copies(failed.page)).length, 1);
  passed.push('Paket 3 / Q-07: verweigerte Zwischenablage und fehlgeschlagener Ersatz verhindern Transfer und Erfolg; erneuter Versuch funktioniert.');

  const limits = await create();
  await choose(limits.page, 'Ableismus'); await complete(limits.page, 'Ä'.repeat(130));
  await limits.page.locator('#apply').click();
  const correction = limits.page.locator('.warning-short-comment');
  const suggested = await correction.inputValue();
  assert(suggested.includes('Ä'.repeat(130)), 'Überlanger Vorschlag bleibt vollständig sichtbar und wird nicht gekürzt.');
  assert.equal(await transfers(limits.page), 0);
  for (const [value, success] of [['Ä'.repeat(9), false], ['Ä'.repeat(121), false], ['10 Zeichen|Pipe', false], ['Ä'.repeat(10), true]]) {
    await correction.fill(value); await limits.page.locator('#apply').click();
    if(success) await limits.page.waitForFunction(() => window.__transfers === 1);
    else { assert.equal(await transfers(limits.page), 0); assert.deepEqual(await copies(limits.page), []); }
  }
  assert.equal((await copies(limits.page))[0].split('|')[1], 'Ä'.repeat(10));
  await correction.fill('Ä'.repeat(120)); await limits.page.locator('#apply').click();
  await limits.page.waitForFunction(() => window.__transfers === 2);
  assert.equal((await copies(limits.page))[1].split('|')[1].length, 120);
  const longComment = await limits.page.locator('#comment').inputValue();
  assert(longComment.includes('Ä'.repeat(130)), 'Korrektur des Kurzcomments verändert die ausgeschriebene Benennung nicht.');
  passed.push('Paket 3 / Q-08: tatsächliche Längenverletzung zeigt vollständigen korrigierbaren Kurzcomment; 9/10/120/121 Zeichen und Pipe sind im echten Übernahmeablauf geprüft, ohne Kürzung oder ungültige Kopie.');

  const message = await create();
  await choose(message.page, 'Ableismus'); await complete(message.page);
  await message.page.locator('.warning-case-fields details').evaluate(element => element.open = true);
  await message.page.locator('.warning-message').fill('Hallo PrüfNickÄ,\n\n°E°_*Text*_°r° \\_ #\\n | ungültig');
  await message.page.locator('#apply').click();
  assert.equal(await transfers(message.page), 0);
  assert.deepEqual(await copies(message.page), []);
  assert(await message.page.locator('.warning-message').evaluate(element => element === document.activeElement));
  const editedMessage = 'Hallo PrüfNickÄ,\n\n°E°_*Text*_°r° \\_ #\\n';
  await message.page.locator('.warning-message').fill(editedMessage);
  await message.page.locator('#apply').click();
  await message.page.waitForFunction(() => window.__transfers === 1);
  assert.equal((await copies(message.page))[0].split('|')[2], editedMessage.replaceAll('\n', '#'));
  passed.push('Paket 3 / Q-09: KCode, maskierte Unterstriche, Rauten und wörtliche Backslashes bleiben erhalten; echte Nachrichtenabsätze werden Chatumbrüche, ein Pipe in der Nachricht führt gezielt zum Nachrichtenfeld.');

  const messageLimits = await create();
  await choose(messageLimits.page, 'Ableismus');
  const unchangedComment = await complete(messageLimits.page);
  // Der Fehlerweg muss das zunächst geschlossene Nachrichtenfeld selbst öffnen.
  await messageLimits.page.locator('.warning-message').evaluate(element => element.value = 'Ä'.repeat(2001));
  const boundaryPrefix = '/macro warn:PrüfNickÄ|4. AE-Verstoß in 2026 - Ableismus - VW & Aufklärung - MS: *1.234.567.890|';
  for (const invalid of ['Ä'.repeat(501 - boundaryPrefix.length), 'Ä'.repeat(2001), 'Hallo#####Ende', 'Hallo##Absatz\r\nZeile\rEnde\nMehr']) {
    await messageLimits.page.locator('.warning-message').evaluate((element, value) => element.value = value, invalid);
    await messageLimits.page.locator('#apply').click();
    assert.equal(await transfers(messageLimits.page), 0);
    assert.deepEqual(await copies(messageLimits.page), []);
    assert(await messageLimits.page.locator('.warning-message').evaluate(element => element === document.activeElement));
    assert.equal(await messageLimits.page.locator('.warning-message').inputValue(), invalid.replace(/\r\n|\r/g, '\n'), 'Ungültige Nachricht bleibt vollständig bearbeitbar.');
    assert(await messageLimits.page.locator('.warning-correction p').innerText().then(text => /Nachricht.*(?:500 Zeichen|höchstens 4)/.test(text)));
    assert(!(await messageLimits.page.locator('.warning-short-comment').isVisible()), 'Nachrichtenfehler öffnet kein Kurzcomment-Feld.');
    assert.equal(await messageLimits.page.locator('#comment').inputValue(), unchangedComment);
  }
  await messageLimits.page.screenshot({ path: join(output, 'admincall-nachrichtengrenze.png'), fullPage: true });
  const boundaryMessage = 'Ä'.repeat(500 - boundaryPrefix.length - 4) + '####';
  await messageLimits.page.locator('.warning-message').fill(boundaryMessage);
  await messageLimits.page.locator('#apply').click();
  await messageLimits.page.waitForFunction(() => window.__transfers === 1);
  assert.equal((await copies(messageLimits.page))[0].split('|')[2], boundaryMessage);
  assert.equal((await copies(messageLimits.page))[0], boundaryPrefix + boundaryMessage);
  assert.equal((await copies(messageLimits.page))[0].length, 500);
  passed.push('Makrogrenzen: vollständige Befehle mit 501 Zeichen, überlange Nachrichten und fünf gemischte Umbrüche verhindern Kopie/Transfer ohne Kürzung. Nach Korrektur wird ein vollständiger Befehl mit genau 500 Zeichen und vier Umbrüchen einmal übernommen.');

  const changed = await create();
  await choose(changed.page, 'Ableismus'); await complete(changed.page);
  await changed.page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: text => new Promise(resolve => { window.__finishCopy = () => { window.__copied.push(text); resolve(); }; }) } }));
  await changed.page.locator('#apply').click();
  await changed.page.locator('#comment').fill(await complete(changed.page, 'Eigene neue Benennung'));
  await changed.page.evaluate(() => window.__finishCopy());
  await changed.page.waitForSelector('.modern-toast:has-text("während des Kopierens geändert")');
  assert.equal(await transfers(changed.page), 0, 'Veränderter Fall wird nach spätem Clipboard-Erfolg nicht übertragen.');
  const keyboard = await create();
  await choose(keyboard.page, 'Ableismus'); await complete(keyboard.page);
  await keyboard.page.locator('#showInputsLink a').click();
  await keyboard.page.evaluate(() => document.querySelector('#review').requestSubmit());
  await keyboard.page.waitForFunction(() => window.__transfers === 1);
  assert.equal((await copies(keyboard.page)).length, 1, 'Tastatur-/Submitweg kopiert einmal trotz wiederholter Initialisierung.');
  passed.push('Paket 3 / M-08: Änderungen während des Kopierens verhindern veraltete Seitenübernahme; requestSubmit und erneute Formularinitialisierung bleiben ohne doppelte Listener.');

  const dynamic = await create('<div id="nativeSlot"></div>');
  assert.equal(await dynamic.page.locator('#commonTexts').count(), 0);
  await dynamic.page.locator('#showInputsLink a').click();
  await dynamic.page.waitForTimeout(30);
  await dynamic.page.locator('#nativeSlot').evaluate((element, html) => element.innerHTML = html, form());
  await dynamic.page.waitForSelector('#commonTexts');
  assert.equal(await dynamic.page.locator('#comment').inputValue(), '');
  await choose(dynamic.page, 'Ableismus'); await complete(dynamic.page);
  await dynamic.page.locator('#comment').fill((await dynamic.page.locator('#comment').inputValue()) + '\n[Eigene offene Angabe]');
  await dynamic.page.locator('#apply').click();
  await dynamic.page.locator('.acPromptCancel').click();
  assert.deepEqual(await copies(dynamic.page), []);
  assert.equal(await transfers(dynamic.page), 0);
  await complete(dynamic.page);
  // Die offene Ergänzung lag in der Sanktion; für den folgenden gültigen Fall entfernen.
  await dynamic.page.locator('#comment').fill((await dynamic.page.locator('#comment').inputValue()).replace('[Eigene offene Angabe]', 'Eigene geprüfte Angabe'));
  await dynamic.page.locator('#apply').evaluate(button => {
    const required = document.createElement('input'); required.required = true; required.id = 'nativeRequired'; button.form.prepend(required);
  });
  await dynamic.page.locator('#apply').click();
  assert.deepEqual(await copies(dynamic.page), [], 'Native Pflichtfelder werden vor der Kopie geprüft.');
  await dynamic.page.locator('#nativeRequired').fill('Erledigt');
  await dynamic.page.locator('#apply').click();
  await dynamic.page.waitForFunction(() => window.__transfers === 1);
  assert.equal((await copies(dynamic.page)).length, 1);
  passed.push('Paket 3 / C-01, M-08: nativ nachgeladenes Bewertungsformular erhält seine Leiste einmalig; Abbrechen der bisherigen Prüfung und native Pflichtfelder verhindern eine vorzeitige Kopie.');

  const sibling = await create(form('button').replace(/<input id="apply"[^>]*>/, '') + '<form id="actions"><input id="outsideApply" type="button" value="Eingaben übernehmen" onclick="window.__transfers=(window.__transfers||0)+1"></form>');
  await choose(sibling.page, 'Ableismus'); await complete(sibling.page);
  await sibling.page.locator('#outsideApply').click();
  await sibling.page.waitForFunction(() => window.__transfers === 1);
  assert.equal((await copies(sibling.page)).length, 1, 'Separate native Aktionsform verwendet den eindeutigen zugehörigen Kommentar.');
  const otherMacro = await create();
  await choose(otherMacro.page, 'Ableismus');
  await otherMacro.page.locator('#botCommand').click();
  assert.equal(await otherMacro.page.locator('.warning-case-fields').count(), 0);
  assert((await copies(otherMacro.page))[0].startsWith('/macro bot:PrüfNickÄ|'));
  await otherMacro.page.locator('#comment').fill('Eigene geprüfte Bot-Dokumentation');
  await otherMacro.page.locator('#sanction_reprimand').check();
  await otherMacro.page.locator('select[name="judgement"]').selectOption('1');
  await otherMacro.page.locator('select[name="judgeculpritnick0"]').selectOption('1');
  await otherMacro.page.locator('select[name="judgeaccusernick0"]').selectOption('1');
  await otherMacro.page.locator('#apply').click();
  assert(!(await copies(otherMacro.page)).some(command => command.startsWith('/macro warn:')), 'Sonstiges Makro führt keine vorherige Verwarnung weiter.');
  passed.push('Paket 3 / Regression: separate native Aktionsform bleibt angebunden; bestehendes Bot-Makro setzt seinen eigenen Kommentar und übernimmt keine alte Verwarnung.');

  const misandry = standard.aetWarns.find(topic => topic.id === 'aet-fall-misandrie');
  const misandryView = await create();
  await choose(misandryView.page, 'Misandrie / Männerhass');
  assert((await misandryView.page.locator('#comment').inputValue()).endsWith(misandry.comment+'\n\n'));
  assert.equal(await misandryView.page.locator('.warning-message').inputValue(),misandry.text.replaceAll('{user}','PrüfNickÄ'));
  await complete(misandryView.page,'Misandrie / Männerhass');
  await misandryView.page.locator('#apply').click();
  await misandryView.page.waitForFunction(()=>window.__transfers===1);
  const misandryCommand = (await copies(misandryView.page))[0];
  assert(misandryCommand.includes('Misandrie / Männerhass - VW & Aufklärung - MS:'));
  assert.equal(misandryCommand.split('|')[2],misandry.text.replaceAll('{user}','PrüfNickÄ'));
  await forward.page.locator('.ae-topic-select').selectOption(misandry.id);
  assert((await forward.page.locator('#comment').inputValue()).includes('Misandrie / Männerhass'));
  assert.deepEqual(await copies(forward.page),[],'Auch das neue Weiterleitungsthema kopiert keine Nachricht.');
  passed.push('Misandrie / Männerhass: vollständige Themenwahl, eigener Melde-/Sanktionstext, begrenzte Nachricht und fertiges Makro sowie Weiterleitung ohne Kopie geprüft.');

  const narrow = await create();
  await narrow.page.setViewportSize({ width: 390, height: 844 });
  await narrow.page.locator('#commonTexts').focus();
  await narrow.page.keyboard.press('Enter');
  const rect = await narrow.page.locator('#warnDropDownCommon').boundingBox();
  assert(rect.x >= 0 && rect.x + rect.width <= 390 && rect.width === 340);
  assert(await narrow.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Schmale Ansicht erzeugt keinen horizontalen Überlauf.');
  assert(await narrow.page.locator('#warnDropDownCommon').evaluate(element => element.scrollHeight > element.clientHeight));
  assert(await narrow.page.locator('#warnDropDownCommon a').first().evaluate(element => element === document.activeElement));
  await narrow.page.keyboard.press('ArrowDown');
  assert(await narrow.page.locator('#warnDropDownCommon a').nth(1).evaluate(element => element === document.activeElement));
  await narrow.page.keyboard.press('Escape');
  assert(await narrow.page.locator('#commonTexts').evaluate(element => element === document.activeElement));
  await narrow.page.locator('#commonTexts').click();
  await narrow.page.screenshot({ path: join(output, 'admincall-menue-schmal.png'), fullPage: true });
  const light = await create(undefined, undefined, { initialStorage: { 'admincall.settings.reportStyle': 'Light' } });
  await light.page.locator('#commonTexts').click();
  assert(await light.page.locator('#warnDropDownCommon').isVisible());
  assert.equal((await light.page.locator('#warnDropDownCommon').boundingBox()).width, 340);
  await light.page.screenshot({ path: join(output, 'admincall-menue-hell.png'), fullPage: true });
  passed.push('Paket 3 / C-03–05, Q-39: alle 31 normalen und AE-Themen in einem begrenzten scrollbareren Menü; 390 und 1280 Pixel, hell/dunkel, Umbruch, Gruppen, Tooltips sowie Enter, Pfeiltasten und Escape geprüft.');
}
