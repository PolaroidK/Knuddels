import assert from 'node:assert/strict';
import { join } from 'node:path';

export async function checkPhotoWorkflow({ fixture, passed, output, fakeImage }) {
  let expectedHttpErrors = 0;
  const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
  const shell = body => '<!doctype html><html lang="de"><meta charset="utf-8"><style>body{margin:16px;font-size:14px} .photo_cell_line{display:inline-block;vertical-align:top;width:210px;padding:8px;margin:6px;border:1px solid #aaa}img{background:linear-gradient(135deg,#c9d9ed,#eff5fb)}select{max-width:100%}</style><body>' + body + '</body></html>';
  const single = '<h1>Synthetische Fotoansicht</h1><div id="kmain"><div class="photosingleview"><img class="albumimage" src="samplel.jpg?token=mall#l" width="240" height="200"></div></div>';
  async function make(path, html, plan = {}) {
    const requests = { api: [], images: [] };
    const view = await fixture('Extended_Photo_Administration.js', 'https://photo.knuddels.de/' + path, shell(html), { photoRoute: async route => {
      const request = route.request(), url = request.url();
      if (plan.visual && request.resourceType() === 'image') {
        await route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="200"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#b8d0e7"/><stop offset="1" stop-color="#edf4fb"/></linearGradient></defs><rect width="240" height="200" fill="url(#g)"/><path d="M0 160L65 80 135 165 185 110 240 165V200H0Z" fill="#7fa2c0"/><circle cx="182" cy="48" r="19" fill="#fff3cb"/><text x="120" y="184" text-anchor="middle" font-size="13" font-family="sans-serif" fill="#173c5b">Synthetisches Testbild</text></svg>' });
        return true;
      }
      if (url.includes('ai_detection')) {
        requests.api.push(url);
        const answer = plan.answers?.shift() || { score: plan.score ?? 0.7, delay: plan.delay ?? 0 };
        if (answer.delay) await new Promise(resolve => setTimeout(resolve, answer.delay));
        const status = answer.status || 200;
        if (status >= 400) expectedHttpErrors++;
        try { await route.fulfill({ status, contentType: answer.raw ? 'text/html' : 'application/json', headers: { 'access-control-allow-origin': '*' },
          body: answer.raw || JSON.stringify(answer.data || { data: { classes: [{ class: 'not_ai_generated', score: 0.99 }, { class: 'ai_generated', score: answer.score }] } }) }); } catch { /* Ein gezielt abgebrochener Abruf braucht keine Antwort mehr. */ }
        return true;
      }
      if (request.resourceType() === 'fetch') {
        requests.images.push(url);
        const status = plan.imageFailure || (plan.variantMissing && new URL(url).pathname.endsWith('vl.jpg') ? 404 : 200);
        if (status >= 400) expectedHttpErrors++;
        await route.fulfill({ status, contentType: plan.imageHtml ? 'text/html' : 'image/png', headers: { 'access-control-allow-origin': '*' }, body: plan.imageHtml ? '<html>Login</html>' : fakeImage });
        return true;
      }
      return false;
    } });
    return { ...view, requests, plan };
  }
  const done = page => page.waitForFunction(() => { const button = document.querySelector('.ai-check-button'); return button && !button.disabled && button.textContent === 'Erneut prüfen'; });
  const apiStarted = async (view, count = 1) => {
    for (let i = 0; i < 100 && view.requests.api.length < count; i++) await view.page.waitForTimeout(10);
    assert(view.requests.api.length >= count, 'Der künstliche Dienstabruf hat begonnen.');
  };
  const click = async page => { await page.locator('.ai-check-button').first().click(); await done(page); };

  const nativeProfile = await make('photos-profile.html', '<h1>Synthetische Profilansicht</h1><div style="text-align:center">'
    + '<div class="imgcontainer" style="display:inline-block;line-height:0.1px;text-align:center;width:286px"><img class="large" src="native-profile.jpg" width="280" height="280" style="display:block;border:1px solid #222;padding:2px"></div></div>', { score: 0.0004, visual: true });
  await click(nativeProfile.page);
  for (const width of [1280,390]) {
    await nativeProfile.page.setViewportSize({width,height:900});
    const sizes = await nativeProfile.page.evaluate(()=>{
      const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}};
      const image=document.querySelector('.ai-image-wrapper img'),result=document.querySelector('.ai-result-container'),label=result.querySelector('.ai-result-label');
      return {image:rect(image),result:rect(result),font:getComputedStyle(result).fontSize,lineHeight:getComputedStyle(label).lineHeight,label:rect(label),heading:rect(result.querySelector('.ai-result-heading')),
        overflow:document.documentElement.scrollWidth>innerWidth};
    });
    assert.equal(sizes.font,'14px'); assert(parseFloat(sizes.lineHeight)>=19);
    assert(Math.abs(sizes.image.x+sizes.image.width/2-sizes.result.x-sizes.result.width/2)<1);
    assert(sizes.result.width<sizes.image.width,'Der Ergebnisblock folgt dem Inhalt statt der vollen Bildbreite.');
    assert(sizes.label.y>=sizes.heading.y+sizes.heading.height+3,'Beide Textzeilen erhalten ihren eigenen Platz.');
    assert.equal(sizes.image.width,286,'Die native Fotogröße bleibt erhalten.'); assert(!sizes.overflow);
  }
  await nativeProfile.page.locator('.ai-check-button').focus(); await nativeProfile.page.keyboard.press('Tab');
  const infoButton = nativeProfile.page.locator('.ai-info');
  assert.equal(await infoButton.innerText(),'i');
  assert.deepEqual(await infoButton.evaluate(e=>({width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height,focus:getComputedStyle(e).outlineStyle})),{width:18,height:18,focus:'solid'});
  assert.equal(await infoButton.getAttribute('title'),await infoButton.getAttribute('aria-label'));
  await nativeProfile.page.screenshot({path:join(output,'foto-profil-native-zeilenhoehe.png'),fullPage:true});
  passed.push('Native Foto-Profilbox mit 0.1px Zeilenhöhe: Ergebnis mit 14-Pixel-Schrift und eigener Zeilenhöhe, kompakt unter dem unverändert großen Foto zentriert, ohne Überlauf bei 390/1280 Pixeln; Rohscore 0.0004 bleibt 0,04 %.');
  assert.equal(await nativeProfile.page.locator('.ai-result-main strong').innerText(),'0,04 %');

  const options = ['Ok', 'FakeAttemptProfile', ...Array.from({ length: 30 }, (_, i) => 'Manual' + i)];
  const names = ['Älex & $§  (alt)', 'Andere Person', 'Ohne Altersangabe'];
  const cells = names.map((name, i) => '<div class="photo_cell_line"><div class="photo_cell_header">Foto ' + (i + 1) + '</div><div class="user-info">'
    + escape(name + (i === 2 ? '' : ' (männlich, ' + (17 + i) + ')')) + '</div><img class="userimage" src="photo' + i + 'l.jpg" width="96" height="96">'
    + '<select name="p' + i + '" onchange="window.__nativeChanges=(window.__nativeChanges||0)+1">' + options.map(value => '<option value="' + value + '">' + value + '</option>').join('') + '</select></div>').join('');
  const actions = await make('photos-admin-profilecontrol.html', '<h1>Fotoverwaltung – synthetische Prüfung</h1><form onsubmit="event.preventDefault();window.__nativeSubmits=(window.__nativeSubmits||0)+1"><div class="new_photo">' + cells + '</div><input type="submit" value="Bewertung absenden"></form>', { score: 0.5 });
  const page = actions.page;
  const originalOptions = await page.locator('select').evaluateAll(selects => selects.map(select => Array.from(select.options, option => option.value)));
  await page.locator('select[name=p1]').selectOption('Manual8');
  await page.locator('img.userimage').first().click();
  assert.equal(await page.locator('select[name=p0]').inputValue(), 'Ok');
  assert.equal(await page.locator('select[name=p1]').inputValue(), 'Manual8');
  assert.equal(await page.evaluate(() => window.__nativeChanges), 1, 'Programmgesteuerte Auswahl ruft keinen nativen Absendehandler auf.');
  await page.locator('select[name=p0]').selectOption('Manual9');
  await click(page);
  assert.equal(await page.locator('select[name=p0]').inputValue(), 'Manual9');
  assert.equal(await page.locator('select[name=p1]').inputValue(), 'Manual8');
  await page.locator('.photo-bot').first().click();
  await page.waitForFunction(() => document.querySelector('select[name=p0]').value === 'FakeAttemptProfile');
  assert.deepEqual(await page.evaluate(() => window.__copied), ['/macro bot:Älex & $§  (alt)']);
  assert.match(await page.locator('.photo-notice').innerText(), /^Bot-Makro für Älex & \$§  \(alt\) kopiert\.$/);
  assert.equal(await page.locator('select[name=p1]').inputValue(), 'Manual8');
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('Verweigert')) } }));
  await page.locator('.photo-bot').nth(1).click();
  await page.waitForFunction(() => document.querySelector('.photo-notice')?.textContent.includes('konnte nicht kopiert werden'));
  assert.equal(await page.locator('select[name=p1]').inputValue(), 'Manual8');
  assert.equal(await page.evaluate(() => window.__nativeSubmits || 0), 0);
  assert.deepEqual(await page.locator('select').evaluateAll(selects => selects.map(select => Array.from(select.options, option => option.value))), originalOptions);
  assert(await page.locator('.photo_cell_line').nth(0).evaluate(element => element.classList.contains('photo-underage')));
  assert(!(await page.locator('.photo_cell_line').nth(1).evaluate(element => element.classList.contains('photo-underage'))));
  assert(!(await page.locator('.photo_cell_line').nth(2).evaluate(element => element.classList.contains('photo-underage'))));
  assert(!(await page.locator('body').innerText()).includes('Unter 18'));
  passed.push('Paket 5 / Q-25,26,35: Okay und Bot betreffen nur das richtige Bild; Nickklammern/Sonderzeichen, Clipboard-Verweigerung und alle 32 vorhandenen Auswahloptionen bleiben korrekt. KI verändert keine Fotoentscheidung, nichts wird abgesendet; U18-Farbe nur bei angegebenem Alter unter 18.');

  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: text => new Promise(resolve => { window.__finishBot = () => { window.__copied.push(text); resolve(); }; }) } }));
  await page.locator('.photo-bot').nth(1).click();
  await page.locator('select[name=p1]').selectOption('Manual10');
  await page.evaluate(() => window.__finishBot());
  await page.waitForFunction(() => document.querySelector('.photo-notice')?.textContent.includes('manuell geänderte'));
  assert.equal(await page.locator('select[name=p1]').inputValue(), 'Manual10');
  await actions.inject();
  assert.equal(await page.locator('.photo-bot').count(), 3);
  assert.equal(await page.locator('.ai-image-wrapper').count(), 3);
  assert.equal(await page.locator('#polaroid-photo-style').count(), 1);
  await page.locator('img.userimage').nth(2).click();
  assert.equal(await page.locator('select[name=p2]').inputValue(), 'Ok');
  passed.push('Paket 5 / B-03,K-13: verspäteter Clipboard-Erfolg überschreibt keine inzwischen manuell geänderte Auswahl; vollständige erneute Initialisierung erhält genau einen Handler, Bot-Button, KI-Wrapper und Stil.');

  const values = await make('photos-photo.html', single, { score: 0.0003799845147518645, visual: true });
  await click(values.page);
  assert.equal(await values.page.locator('.ai-result-main strong').innerText(), '0,04 %');
  assert.equal(await values.page.locator('.ai-result-label').innerText(), 'Niedriger Prozentwert');
  assert.match(await values.page.locator('.ai-info').getAttribute('title'), /Je höher.*Prüfhinweis, kein Echtheitsnachweis/);
  const imageRect = await values.page.locator('img').boundingBox(), resultRect = await values.page.locator('.ai-result-container').boundingBox();
  assert(resultRect.y >= imageRect.y + imageRect.height, 'KI-Ergebnis steht unter dem Foto.');
  await values.page.locator('.ai-image-wrapper').screenshot({ path: join(output, 'foto-ki-pruefwert.png') });
  for (const [score, text, tier] of [[0, '0,00 %', 'low'], [0.5, '50,00 %', 'medium'], [0.7, '70,00 %', 'high'], [1, '100,00 %', 'high'], [0.00013982207564732912, '0,01 %', 'low']]) {
    values.plan.score = score; const count = values.requests.api.length; await click(values.page);
    assert.equal(await values.page.locator('.ai-result-main strong').innerText(), text);
    assert(await values.page.locator('.ai-result-container').evaluate((element, level) => element.classList.contains('ai-' + level), tier));
    assert.equal(values.requests.api.length, count + 1, 'Ein erfolgreiches Ergebnis wird nicht automatisch erneut hochgeladen.');
  }
  assert(!(await values.page.locator('img').evaluate(element => element.classList.contains('ai-generated-image') || element.classList.contains('ai-modified-image'))));
  passed.push('Paket 5 / Q-27,28,33: Anzeige unter dem Foto mit Tooltip, deutschen Prozenten, beiden bestätigten Rohscores und Grenzen 0/50/70/100 Prozent. Erneute niedrige Prüfung entfernt gelbe/rote Altmarkierungen; Erfolg lädt nicht nochmals hoch.');

  const retry = await make('photos-photo.html', single, { answers: [{ status: 503, delay: 80 }, { raw: '<html>Login</html>', delay: 80 }, { score: 0.7, delay: 120 }] });
  await retry.page.locator('.ai-check-button').click();
  await retry.page.waitForSelector('.ai-check-button:has-text("Prüfung wird wiederholt")');
  await done(retry.page);
  assert.equal(await retry.page.locator('.ai-result-main strong').innerText(), '70,00 %');
  assert.equal(retry.requests.api.length, 3);
  assert.equal(new Set(retry.requests.api.map(url => new URL(url).hostname)).size, 3);
  const failure = await make('photos-photo.html', single, { answers: Array.from({ length: 4 }, () => ({ status: 503 })) });
  await click(failure.page);
  assert.match(await failure.page.locator('.ai-result-container').innerText(), /Prüfdienst/);
  assert.equal(await failure.page.locator('.ai-check-button').innerText(), 'Erneut prüfen');
  assert.equal(failure.requests.api.length, 4);
  assert.equal(new Set(failure.requests.api.map(url => new URL(url).hostname)).size, 4);
  failure.plan.score = 0.1; await click(failure.page);
  assert.equal(await failure.page.locator('.ai-result-main strong').innerText(), '10,00 %');
  const invalid = await make('photos-photo.html', single, { answers: [{ data: {} }, { data: { data: { classes: [{ class: 'not_ai_generated', score: 0.9 }] } } }, { score: -0.5 }, { score: 1.4 }] });
  await click(invalid.page);
  assert.match(await invalid.page.locator('.ai-result-container').innerText(), /Prüfdienst/);
  assert.equal(await invalid.page.locator('.ai-result-main strong').count(), 0);
  const timeout = await make('photos-photo.html', single, { answers: Array.from({ length: 4 }, () => ({ score: 0.7, delay: 400 })) });
  await timeout.page.evaluate(() => {
    const original = window.setTimeout;
    window.setTimeout = (callback, delay, ...args) => original(callback, delay === 12000 ? 100 : delay, ...args);
  });
  await click(timeout.page);
  assert.equal(timeout.requests.api.length, 4);
  assert.match(await timeout.page.locator('.ai-result-container').innerText(), /Prüfdienst/);
  await timeout.page.waitForTimeout(450);
  passed.push('Paket 5 / Q-29,31: zwei Dienstfehler führen automatisch zum dritten Vermittler; nach vier Fehlern bleibt manuelles Wiederholen möglich. HTTP/HTML, fehlende Klasse und ungültige Scores erzeugen keinen Prozentwert; jeder Vermittler wird je Prüfung höchstens einmal verwendet.');

  const variant = await make('photos-photo.html', single, { variantMissing: true, score: 0.2 });
  await click(variant.page);
  assert(variant.requests.images[0].includes('/samplevl.jpg?token=mall'));
  assert(variant.requests.images[1].includes('/samplel.jpg?token=mall'));
  assert.equal(variant.requests.api.length, 1);
  const badImage = await make('photos-photo.html', single, { imageHtml: true });
  await click(badImage.page);
  assert.match(await badImage.page.locator('.ai-result-container').innerText(), /Ausgangsbild/);
  assert.equal(badImage.requests.api.length, 0);
  const missing = await make('photos-profile.html', '<img class="large" width="96" height="96">');
  await click(missing.page);
  assert.match(await missing.page.locator('.ai-result-container').innerText(), /Bildadresse fehlt/);
  const links = await make('photos-admin-profile.html', '<a id="google" href="https://www.google.com/searchbyimage?image_url=https%3A%2F%2Fphoto.knuddels.de%2Fpro0l4.jpg%3Ftoken%3Dlastl&keep=mall">Google</a><a id="yandex">Yandex</a><div class="new_photo"><img class="userimage" src="https://photo.knuddels.de/image/pro0l4.jpg?key=lastl" width="96" height="96"></div>');
  const outer = new URL(await links.page.locator('#google').getAttribute('href'));
  assert.equal(outer.searchParams.get('image_url'), 'https://photo.knuddels.de/pro0vl.jpg?token=lastl');
  assert.equal(outer.searchParams.get('keep'), 'mall');
  assert.equal(await links.page.locator('#yandex').getAttribute('href'), null);
  assert((await links.page.locator('img').getAttribute('src')).endsWith('/image/pro0vl.jpg?key=lastl'));
  passed.push('Paket 5 / Q-30,B-06: relative/absolute Bildadressen und Suchlinks erhalten Parameter; nur Dateipfade werden umgestellt. Fehlende Werte brechen die Seite nicht ab, fehlende Großvariante fällt auf das Original zurück, unlesbares Ausgangsbild startet keinen Dienstabruf.');

  const switched = await make('photos-photo.html', single, { answers: [{ score: 0.9, delay: 250 }] });
  await switched.page.locator('.ai-check-button').click();
  await apiStarted(switched);
  await switched.page.locator('img').evaluate(image => image.src = 'otherl.jpg');
  await switched.page.waitForFunction(() => document.querySelector('.ai-check-button')?.textContent === 'KI prüfen');
  await switched.page.waitForTimeout(300);
  assert.equal(await switched.page.locator('.ai-result-main').count(), 0);
  assert(!(await switched.page.locator('img').evaluate(image => image.classList.contains('ai-generated-image'))));
  assert.equal(switched.requests.api.length, 1, 'Abbruch startet keine weiteren Vermittler.');
  switched.plan.score = 0.7; await click(switched.page);
  await switched.page.evaluate(() => { location.hash = 'anderes-foto'; });
  await switched.page.waitForFunction(() => document.querySelector('.ai-check-button')?.textContent === 'KI prüfen');
  assert.equal(await switched.page.locator('.ai-result-main').count(), 0);
  assert(!(await switched.page.locator('img').evaluate(image => image.classList.contains('ai-generated-image'))));
  switched.plan.answers = [{ score: 0.9, delay: 250 }];
  const beforeRestart = switched.requests.api.length;
  await switched.page.locator('.ai-check-button').click(); await apiStarted(switched, beforeRestart + 1);
  await switched.inject();
  await switched.page.waitForTimeout(300);
  assert.equal(await switched.page.locator('.ai-result-main').count(), 0);
  assert.equal(await switched.page.locator('.ai-image-wrapper').count(), 1);
  assert.equal(await switched.page.locator('.ai-check-button').count(), 1);
  assert.equal(await switched.page.locator('#polaroid-photo-style').count(), 1);
  const lateError = await make('photos-photo.html', single, { answers: [{ raw: '<html>Keine Dienstantwort</html>', delay: 250 }] });
  await lateError.page.locator('.ai-check-button').click(); await apiStarted(lateError);
  await lateError.page.locator('img').evaluate(image => {
    const next = image.cloneNode(); next.src = 'replacedl.jpg'; image.replaceWith(next);
  });
  await lateError.page.waitForTimeout(300);
  assert.equal(await lateError.page.locator('.ai-result-container').innerText(), '');
  assert.equal(await lateError.page.locator('.ai-check-button').count(), 1);
  await lateError.page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
  await lateError.page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  assert.equal(await lateError.page.locator('.ai-check-button').count(), 1);
  passed.push('Paket 5 / Q-32,K-12,13: Quell-/Hashwechsel verwirft laufende und fertige Ergebnisse samt Warnmarkierungen; verspätete Antwort und erneute vollständige Initialisierung erzeugen kein Ergebnis am falschen Bild und keine doppelten Wrapper oder Buttons.');

  const album = await make('photos-album.html', '<div class="albumphotos"><img class="userimage" src="album1m12p.jpg" width="96" height="96"></div>');
  assert.equal(await album.page.locator('.ai-check-button').count(), 0);
  const administration = await make('photos-admin-albumcontrol.html', '<div class="photo_content_wrapper"><li class="album_image"><a href="albuml12p.jpg?token=lastm" onclick="window.__imageLinkClicked=true"><img class="userimage" src="album-thumb.jpg" alt="Bildbeschreibung" width="96" height="96"></a><div><span class="detaildata">Person (weiblich, 17)</span></div><select><option value="manual">Ablehnungsgrund</option></select></li><li class="album_image upload_normal"><img class="userimage" src="ignored.jpg"></li></div>');
  await click(administration.page);
  assert.equal(administration.requests.images[0], 'https://photo.knuddels.de/albumvl12p.jpg?token=lastm');
  assert.equal(await administration.page.locator('.ai-check-button').count(), 1);
  assert.equal(await administration.page.locator('select').inputValue(), 'manual');
  assert(!(await administration.page.evaluate(() => window.__imageLinkClicked)));
  assert.equal(await administration.page.locator('.photo-underage').count(), 1);
  await actions.page.setViewportSize({ width: 390, height: 844 });
  await actions.page.locator('.ai-check-button').first().click(); await done(actions.page);
  assert(await actions.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const small = actions.page.locator('.ai-image-wrapper').first();
  const a = await small.locator('img').boundingBox(), b = await small.locator('.ai-result-container').boundingBox();
  assert(b.y >= a.y + a.height);
  await actions.page.screenshot({ path: join(output, 'fotoverwaltung-schmal.png'), fullPage: true });
  passed.push('Paket 5 / Q-34,K-05,06: kein KI-Check in öffentlicher Albumübersicht, passende Einzel-/Profil- und administrative Albumansichten bleiben prüfbar. KI-Klick öffnet keinen Bildlink und verändert keinen Ablehnungsgrund; kleine Bilder und 390-Pixel-Ansicht bleiben ohne überdeckte Aktionen bedienbar.');
  return expectedHttpErrors;
}
