// Prüft die echten Clientdateien in einem frischen Browser mit begrenzten Testereignissen.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const http = require('http');
const { chromium } = require('playwright');
const { createHarness } = require('./platformAudit/KnuddelsBoundaryHarness');
const { BUILD, DIST } = require('./areaPaths');
const dist = path.join(DIST, 'www');
const output = path.join(BUILD, 'platform-client-check');
const entries = fs.readdirSync(dist);
const file = name => entries.find(entry => entry.startsWith(name + '.r') && entry.endsWith('.html'));
const h = createHarness();
for (let id = 1; id <= 50; id++) h.seedProfile(h.user(id), { about: 'b'.repeat(240), alias: 'a'.repeat(24), tags: ['Bär', 'Daddy', 'Twink'], customTags: ['x'.repeat(20), 'y'.repeat(20), 'z'.repeat(20)] });
h.start(); h.receive(h.users[0], 'openLounge'); h.receive(h.users[0], 'refreshProfiles');
const profilePackets = h.events.filter(event => event.type === 'profilesUpdated').map(event => event.data);
const w = createHarness(), manager = w.user(1, { manager: true }); w.seedProfile(manager); w.start();
w.appPersistence.setObject(w.OM.config.blockedWordsKey, Array.from({ length: 200 }, (_, index) => String(index).padStart(3, '0') + '\\'.repeat(29)));
w.app.chatCommands.om(manager); w.receive(manager, 'refreshBlockedWords');
const wordPackets = w.events.filter(event => event.type === 'wordFilterUpdated').map(event => event.data);
w.appPersistence.setObject(w.OM.config.reportsKey, [
  { id: 'r1793185200000', createdAt: w.context.Date.now(), subject: 'Unangenehme Kontaktaufnahme', reason: 'Trotz einer klaren Absage wurden weitere Nachrichten geschickt. Bitte prüft den Vorfall.', status: 'Neu' },
  { id: 'r1793185199999', createdAt: w.context.Date.now() - 1, subject: 'Hinweis zum Umgang im Channel', reason: 'Eine öffentliche Diskussion ist persönlich geworden. Ich wünsche mir Unterstützung durch die Channelleitung.', status: 'Neu' }
]);
const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  if (url.pathname === '/host') {
    const name = file(url.searchParams.get('view'));
    response.setHeader('Content-Type', 'text/html; charset=utf-8');
    response.end('<!doctype html><html><body style="margin:0"><iframe id="app" sandbox="allow-scripts allow-same-origin allow-forms" style="display:block;border:0;width:100vw;height:100vh" src="/' + name + '"></iframe></body></html>');
    return;
  }
  const target = path.resolve(dist, '.' + decodeURIComponent(url.pathname));
  if (!target.startsWith(dist + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile()) { response.writeHead(404); response.end(); return; }
  const extension = path.extname(target);
  response.setHeader('Content-Type', { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png' }[extension] || 'application/octet-stream');
  response.end(fs.readFileSync(target));
});

(async function() {
  fs.mkdirSync(output, { recursive: true });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  const errors = [], checks = [];
  try {
    browser = await chromium.launch({ channel: 'msedge', headless: true });
    const context = await browser.newContext();
    await context.exposeBinding('administrationEvent', async (_, request) => {
      const before = w.events.length;
      w.receive(manager, request.type, request.data);
      return w.events.slice(before).map(event => ({ type: event.type, data: event.data }));
    });
    await context.addInitScript(({ profilePackets, wordPackets }) => {
      const listeners = {};
      window.testEvents = []; window.testClosed = false; window.testHoldReplies = false; window.testQueuedReplies = [];
      const nativeTimeout = window.setTimeout.bind(window);
      window.setTimeout = function(callback, delay) { if (delay === 20000) window.testRequestTimeout = callback; return nativeTimeout.apply(window, arguments); };
      window.testDeliverEvent = function(type, data) { if (listeners[type]) listeners[type]({ data }); };
      window.testFlushReplies = function() { window.testQueuedReplies.splice(0).forEach(event => window.testDeliverEvent(event.type, event.data)); };
      window.Client = {
        pageData: { role: 'AppManager', version: '1.0', userId: 1, profiles: [], words: [], profile: { nickname: 'Testnutzer', alias: 'Alex', about: 'Ruhig und neugierig', status: 'Lust auf Nachrichten', vibe: 'Vers' } },
        addEventListener: (type, callback) => { listeners[type] = callback; },
        sendEvent(type, data) {
          window.testEvents.push({ type, data });
          if ((window.location.pathname.indexOf('only-men-administration.') !== -1 || window.location.pathname.indexOf('only-men-newsletter.') !== -1)) {
            window.administrationEvent({ type, data }).then(events => { if (window.testHoldReplies) window.testQueuedReplies.push(...events); else events.forEach(event => window.testDeliverEvent(event.type, event.data)); });
            return;
          }
          const packets = type === 'refreshProfiles' ? profilePackets : type === 'refreshBlockedWords' ? wordPackets : [];
          packets.forEach((packet, index) => window.setTimeout(() => listeners[type === 'refreshProfiles' ? 'profilesUpdated' : 'wordFilterUpdated']({ data: packet }), 10 * (index + 1)));
          if (type === 'deleteProfile') window.setTimeout(() => listeners.profileDeleted({ data: {} }), 0);
        },
        getHostFrame() { return {getAppViewMode: () => window.location.pathname.includes('only-men-administration.') ? 'POPUP' : 'OVERLAY', setResizable: value => {window.testResizable = value;}}; },
        close() { window.testClosed = true; }
      };
    }, { profilePackets, wordPackets });
    const page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
    const base = 'http://127.0.0.1:' + server.address().port;
    async function open(view, width, height) {
      await page.setViewportSize({ width, height }); await page.goto(base + '/host?view=' + view);
      const frame = page.frameLocator('#app'); await frame.locator('body').waitFor(); return frame;
    }
    for (const width of [560, 375]) {
      const frame = await open('only-men-profile', width, 600);
      await frame.locator('#deleteProfile').click(); await frame.locator('#deleteConfirmation').waitFor({ state: 'visible' });
      assert.equal(await frame.locator('body').evaluate(() => window.testEvents.length), 0);
      await page.screenshot({ path: path.join(output, 'delete-confirmation-' + width + '.png') });
      await frame.locator('#cancelDeleteProfile').click(); assert(await frame.locator('#deleteConfirmation').isHidden());
      await frame.locator('#deleteProfile').click(); await page.keyboard.press('Escape');
      assert(await frame.locator('#deleteConfirmation').isHidden());
      assert.equal(await frame.locator('body').evaluate(() => window.testClosed), false);
      await frame.locator('#deleteProfile').click(); await frame.locator('#confirmDeleteProfile').click();
      await frame.locator('body').evaluate(() => new Promise(resolve => window.setTimeout(resolve, 30)));
      assert.equal(await frame.locator('body').evaluate(() => window.testEvents.filter(event => event.type === 'deleteProfile').length), 1);
      assert.equal(await frame.locator('body').evaluate(() => window.testClosed), true);
      assert(await frame.locator('body').evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
      checks.push('Profillöschung mit Abbrechen, Escape und Bestätigung bei ' + width + ' px');
    }
    for (const [width, height] of [[1000, 160], [601, 160], [320, 160], [375, 160], [600, 160]]) {
      const frame = await open('only-men-header', width, height);
      if (width <= 600) {
        assert(await frame.locator('.mobile-header-navigation').isVisible());
        await frame.locator('#mobileMenuToggle').click(); assert(await frame.locator('#mobileMoreMenu').isVisible());
        const newsletterButton = frame.locator('#mobileMoreMenu [data-onlymen-event="openNewsletter"]');
        assert(await newsletterButton.isVisible());
        assert((await newsletterButton.boundingBox()).y + (await newsletterButton.boundingBox()).height <= 160);
        await page.screenshot({ path: path.join(output, 'header-more-' + width + '.png') });
        await page.keyboard.press('Escape'); assert(await frame.locator('#mobileMoreMenu').isHidden());
      } else { assert(await frame.locator('.header-navigation').isVisible()); }
      assert(await frame.locator('body').evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
      await page.screenshot({ path: path.join(output, 'header-' + width + '.png') });
      checks.push('Header bei ' + width + ' px ohne horizontalen Überlauf');
    }
    let frame = await open('only-men', 560, 600);
    await frame.locator('.card').last().waitFor();
    await frame.locator('body').evaluate(() => new Promise(resolve => window.setTimeout(resolve, 100)));
    assert.equal(await frame.locator('.card').count(), 49);
    await page.screenshot({ path: path.join(output, 'discover.png') });
    checks.push('Alle 49 fremden Anzeigen nach Zusammensetzen der 50 übertragenen Profile');
    frame = await open('only-men-newsletter', 560, 600);
    await frame.locator('#newsletterChoices input').last().waitFor();
    assert.equal(await frame.locator('#newsletterChoices input:checked').count(), 0);
    assert(await frame.locator('#newsletterChoices input').first().isDisabled());
    await frame.locator('#newsletterEnabled').check();
    await frame.locator('#newsletterChoices .newsletter-topic').first().click();
    assert(await frame.locator('#newsletterChoices .newsletter-topic').first().evaluate(element => element.classList.contains('is-selected')));
    await frame.locator('#saveNewsletterPreferences').click();
    await frame.locator('#newsletterNotice').filter({ hasText: 'gespeichert' }).waitFor();
    await page.screenshot({ path: path.join(output, 'newsletter-overlay.png') });
    checks.push('Newsletter wird im eigenen Overlay ausdrücklich abonniert; keine automatische Anmeldung');
    frame = await open('only-men-administration', 850, 720);
    await frame.locator('.report-card').last().waitFor();
    assert.equal(await frame.locator('.report-card').count(), 2);
    assert.equal(await frame.locator('body').evaluate(() => window.testResizable), true);
    await page.screenshot({ path: path.join(output, 'administration-reports.png') });
    await frame.locator('.report-card button').first().click();
    await frame.locator('.report-card').first().waitFor();
    await frame.locator('body').evaluate(() => new Promise(resolve => window.setTimeout(resolve, 100)));
    assert.equal(w.reports().filter(report => report.status === 'Erledigt').length, 1);
    await frame.locator('[data-report-filter="Erledigt"]').click();
    await frame.locator('.report-card .report-handled').waitFor();
    assert.equal(await frame.locator('.report-card').count(), 1);
    await frame.locator('#tab-words').click();
    await frame.locator('#words li').last().waitFor();
    await frame.locator('body').evaluate(() => new Promise(resolve => window.setTimeout(resolve, 100)));
    assert.equal(await frame.locator('#words li').count(), 200);
    checks.push('Alle 200 Sperrwörter nach Zusammensetzen der Ereignispakete');
    await frame.locator('#tab-partners').click();
    await frame.locator('#partnerEditor0 input[type="text"]').fill('MischWerk');
    await frame.locator('#partnerEditor0 .add-variant').click();
    await frame.locator('#partnerEditor0 .add-variant').click();
    await frame.locator('#partnerEditor0 .add-variant').click();
    await frame.locator('#partnerEditor0 textarea').nth(0).fill('Lust auf neue Gespräche? Besuche unseren Partnerchannel {Channel}.');
    await frame.locator('#partnerEditor0 textarea').nth(1).fill('Bei {Channel} warten nette Leute und entspannte Unterhaltung auf dich.');
    await frame.locator('#partnerEditor0 textarea').nth(2).fill('Ein Tapetenwechsel? Schau bei {Channel} vorbei.');
    await frame.locator('#partnerEditor0 button[type="submit"]').click();
    await frame.locator('#partnerEditor0 .editor-hint').filter({ hasText: /Speichern bestätigt/ }).waitFor();
    await frame.locator('#partnerInterval').selectOption('15');
    await frame.locator('#partnerEnabled').check();
    await frame.locator('#partnerSettingsForm button[type="submit"]').click();
    try { await frame.locator('#partnerSchedule').filter({ hasText: 'alle 15 Minuten' }).waitFor({ timeout: 5000 }); }
    catch (error) {
      await page.screenshot({ path: path.join(output, 'administration-failure.png') });
      console.error(JSON.stringify({ settings: w.appPersistence.getObject('onlyMenPartnerAdvertisingV1', null), eventTypes: w.events.slice(-5).map(event => event.type) }, null, 2));
      throw error;
    }
    await page.screenshot({ path: path.join(output, 'administration-partners.png') });
    await frame.locator('#sendPartnerNow').click();
    assert.equal(w.publicMessages.length, 0);
    await frame.locator('#cancelAdminAction').click();
    await frame.locator('#sendPartnerNow').click();
    await frame.locator('#confirmAdminAction').click();
    await frame.locator('#adminNotice').filter({ hasText: 'öffentlich gesendet' }).waitFor();
    assert.equal(w.publicMessages.length, 1);
    await frame.locator('#partnerChoice').selectOption('1');
    await frame.locator('#partnerEditor1 input[type="text"]').fill('Ungespeicherter Entwurf');
    await frame.locator('#tab-announcements').click();
    await frame.locator('#announcementSeriesEditor textarea').first().waitFor();
    await frame.locator('summary').filter({ hasText: 'Einmalige freie Channel-Nachricht' }).click();
    await frame.locator('#manualAnnouncement').fill('Bitte respektiert die Grenzen anderer.');
    await frame.locator('#sendAnnouncementNow').click();
    await frame.locator('#confirmAdminAction').click();
    await frame.locator('#adminNotice').filter({ hasText: 'öffentlich gesendet' }).waitFor();
    assert.equal(w.publicMessages.length, 2);
    await page.screenshot({ path: path.join(output, 'administration-announcements.png') });
    await frame.locator('#tab-texts').click();
    await frame.locator('#botText-morning textarea').first().waitFor();
    await frame.locator('#botText-morning textarea').first().fill('Guten Morgen, {Nick}. Willkommen bei {Channel}!');
    await frame.locator('#botText-morning button[type="submit"]').click();
    await frame.locator('#botText-morning .editor-hint').filter({ hasText: 'gespeichert' }).waitFor();
    await page.screenshot({ path: path.join(output, 'administration-texts.png') });
    await frame.locator('#tab-newsletter').click();
    await frame.locator('#newsletterTopic option').last().waitFor({ state: 'attached' });
    await frame.locator('#newsletterSubject').fill('Neu bei OnlyMen');
    await frame.locator('#newsletterText').fill('Hallo {Nick}, hier sind die Neuigkeiten aus {Channel}.');
    await frame.locator('#saveNewsletter').click();
    await frame.locator('#adminNotice').filter({ hasText: 'Vorlage gespeichert' }).waitFor();
    await frame.locator('#newsletterSubject').fill('Einmalige OnlyMen-Grüße');
    await frame.locator('#newsletterText').fill('Hallo {Nick}, dies ist eine einmalige Zusatzmeldung.');
    await frame.locator('#sendNewsletter').click();
    await frame.locator('#confirmAdminAction').click();
    await frame.locator('.newsletter-history-details summary').click();
    await frame.locator('#newsletterHistory').filter({ hasText: '1 versendet' }).waitFor();
    assert.equal(w.appPersistence.getObject('onlyMenNewsletterV1').drafts.app.subject, 'Neu bei OnlyMen');
    assert(manager.messages.some(message => message.includes('Einmalige OnlyMen-Grüße')));
    await page.screenshot({ path: path.join(output, 'administration-newsletter.png') });
    checks.push('Bottexte gespeichert; Newsletter nach Bestätigung an ausdrückliches Abo versendet');
    await frame.locator('#tab-partners').click();
    assert.equal(await frame.locator('#partnerEditor1 input[type="text"]').inputValue(), 'Ungespeicherter Entwurf');
    await frame.locator('#tab-operations').click();
    await frame.locator('#operationWords').filter({ hasText: '200' }).waitFor();
    await frame.locator('#requestAppUpdate').click();
    await frame.locator('#confirmAdminAction').click();
    await frame.locator('#adminNotice').filter({ hasText: 'App-Version ' + w.OM.version + ' ist unverändert' }).waitFor();
    assert.equal(w.updates.length, 0);
    await page.screenshot({ path: path.join(output, 'administration-operations.png') });
    await frame.locator('#closeAdministration').click();
    assert(await frame.locator('#adminCloseConfirmation').isVisible());
    await page.keyboard.press('Escape');
    assert(await frame.locator('#adminCloseConfirmation').isHidden());
    assert.equal(await frame.locator('body').evaluate(() => window.testClosed), false);
    checks.push('Meldungen bearbeiten; Partner speichern und senden; Botnachricht senden; Entwürfe bei Tabwechsel erhalten; Update bei unveränderter App-Version verhindert');
    for (const [width, height] of [[320, 720], [375, 720], [700, 390]]) {
      frame = await open('only-men-administration', width, height);
      await frame.locator('.report-card').last().waitFor();
      for (const tab of ['reports', 'words', 'partners', 'announcements', 'texts', 'newsletter', 'operations']) {
        await frame.locator('#tab-' + tab).click();
        assert(await frame.locator('#panel-' + tab).isVisible());
        assert(await frame.locator('body').evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
        await page.screenshot({ path: path.join(output, 'administration-' + tab + '-' + width + '.png') });
      }
      await frame.locator('#tab-texts').click();
      await frame.locator('#botTextCategory').selectOption('updateRestart');
      assert.equal(await frame.locator('.bot-text-editor:visible textarea').count(), 1);
      await frame.locator('#botTextCategory').selectOption('greetings');
      await frame.locator('[data-period="night"]').click();
      assert.equal(await frame.locator('.bot-text-editor:visible').count(), 1);
      await frame.locator('#tab-newsletter').click();
      await frame.locator('#newsletterTopic').selectOption('channel');
      await frame.locator('#newsletterText').fill('Mobiler Themenentwurf bei ' + width);
      await frame.locator('#newsletterTopic').selectOption('app');
      await frame.locator('#newsletterTopic').selectOption('channel');
      assert.equal(await frame.locator('#newsletterText').inputValue(), 'Mobiler Themenentwurf bei ' + width);
      checks.push('Kategorien, Tageszeiten und Newsletter-Themenwechsel bei ' + width + ' px mit erhaltenem Entwurf');
      checks.push('Alle sieben Verwaltungsbereiche bei ' + width + ' × ' + height + ' px ohne horizontalen Überlauf');
    }
    await frame.locator('#tab-reports').click(); await page.keyboard.press('End');
    assert.equal(await frame.locator('#tab-operations').getAttribute('aria-selected'), 'true');
    await frame.locator('#closeAdministration').click();
    assert(await frame.locator('#adminCloseConfirmation').isVisible());
    await frame.locator('#discardAdministration').click();
    assert(await frame.locator('body').evaluate(() => window.testClosed));
    for (const [width, height] of [[320, 600], [375, 600], [700, 390]]) {
      frame = await open('only-men-newsletter', width, height);
      await frame.locator('#newsletterChoices input').last().waitFor();
      assert(await frame.locator('body').evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
      const saveBounds = await frame.locator('#saveNewsletterPreferences').boundingBox();
      assert(saveBounds.y + saveBounds.height <= height);
      await page.screenshot({ path: path.join(output, 'newsletter-overlay-' + width + '.png') });
      checks.push('Eigenes Newsletter-Overlay bei ' + width + ' × ' + height + ' px mit erreichbarer Speicheraktion');
    }
    await frame.locator('#newsletterUnsubscribe').click();
    await frame.locator('#newsletterNotice').filter({ hasText: 'abbestellt' }).waitFor();
    assert.equal(manager.getPersistence().getObject('onlyMenNewsletterSubscriptionV1', null), null);
    checks.push('Newsletter im eigenen Overlay vollständig abbestellt');
    frame = await open('only-men-administration', 850, 720);
    await frame.locator('#tab-texts').click();
    await frame.locator('#botText-morning textarea').first().waitFor();
    assert.equal(await frame.locator('.bot-text-editor:visible').count(), 1);
    await frame.locator('[data-period="day"]').click();
    assert.equal(await frame.locator('#botText-day textarea').count(), 5);
    await frame.locator('#botText-day .add-variant').click();
    assert.equal(await frame.locator('#botText-day textarea').count(), 6);
    await frame.locator('#botText-day .remove-variant').last().click();
    assert.equal(await frame.locator('#botText-day textarea').count(), 5);
    await frame.locator('#botText-day textarea').first().fill('Mein Tagesentwurf für {Nick}.');
    await frame.locator('[data-period="morning"]').click();
    await frame.locator('[data-period="day"]').click();
    assert.equal(await frame.locator('#botText-day textarea').first().inputValue(), 'Mein Tagesentwurf für {Nick}.');
    await frame.locator('#botTextCategory').selectOption('updateRestart');
    assert.equal(await frame.locator('.bot-text-editor:visible textarea').count(), 1);
    assert(await frame.locator('#botText-updateRestart .add-variant').isHidden());
    await frame.locator('#botTextCategory').selectOption('greetings');
    await frame.locator('body').evaluate(() => { window.testHoldReplies = true; });
    await frame.locator('#botText-day button[type="submit"]').click();
    assert(await frame.locator('#botText-day textarea').first().isDisabled());
    await frame.locator('body').evaluate(() => {
      window.testRequestTimeout();
      window.testDeliverEvent('administrationRequestCompleted', { requestId: 'falsche-antwort' });
    });
    assert(await frame.locator('#adminNotice').filter({ hasText: 'Noch keine Serverbestätigung' }).isVisible());
    assert(await frame.locator('#botText-day textarea').first().isDisabled());
    await frame.locator('#closeAdministration').click(); assert(await frame.locator('#adminCloseConfirmation').isVisible());
    await page.keyboard.press('Escape');
    await frame.locator('body').evaluate(() => { window.testHoldReplies = false; window.testFlushReplies(); });
    await frame.locator('#botText-day .editor-hint').filter({ hasText: 'gespeichert' }).waitFor();
    assert(await frame.locator('#botText-day textarea').first().isEnabled());
    await frame.locator('#botText-day textarea').first().fill('Weiterer lokaler Entwurf für {Nick}.');
    const otherManager = w.user(999, { manager: true }); w.app.chatCommands.om(otherManager);
    w.receive(otherManager, 'saveBotText', { key: 'day', variants: ['Aktueller Serverstand für {Nick}.'] });
    await frame.locator('#tab-words').click(); await frame.locator('#tab-texts').click();
    await frame.locator('#botText-day .editor-hint').filter({ hasText: 'neue Serverdaten' }).waitFor();
    assert.equal(await frame.locator('#botText-day textarea').first().inputValue(), 'Weiterer lokaler Entwurf für {Nick}.');
    await frame.locator('#botText-day button[type="submit"]').click();
    await frame.locator('#adminNotice').filter({ hasText: 'Neue Serverdaten' }).waitFor();
    assert.equal(w.appPersistence.getObject('onlyMenBotTextsV1').templates.day[0], 'Aktueller Serverstand für {Nick}.');
    await frame.locator('#botText-day .reload-server').click(); await frame.locator('#confirmAdminAction').click();
    assert.equal(await frame.locator('#botText-day textarea').first().inputValue(), 'Aktueller Serverstand für {Nick}.');
    await frame.locator('#adminContent').evaluate(element => { element.scrollTop = 0; });
    await page.screenshot({ path: path.join(output, 'administration-texts-selection.png') });
    checks.push('Ein ausgewählter Texteditor; flexible Varianten; Tageszeitentwürfe; 20-Sekunden-Hinweis; fremde Antwort ignoriert; Konflikte erhalten lokale Texte');
    assert.deepEqual(errors, []);
    fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify({ checks, pageErrors: errors }, null, 2) + '\n');
    console.log(JSON.stringify({ checks, pageErrors: errors }, null, 2));
  } finally {
    if (browser) await browser.close(); await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
