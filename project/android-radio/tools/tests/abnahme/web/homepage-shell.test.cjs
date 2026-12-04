// Seitenübergreifend: Konto-Panel, Besuchertexte, Fehlerzustände, Hosting-Ausgabe und Bühne.
const { test, expect } = require('../../hilfen/browser.cjs');
const { isolatedPage, visitorText } = require('../../hilfen/homepage.fixture.cjs');

test('Strg und die ^-Taste schalten das bestehende Panel ohne Radio-Symbol um', async ({ page }) => {
  const verify = await isolatedPage(page);
  await page.goto('/preview/');
  await expect(page.locator('.topbar')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-navigation-ready','true');
  const drawer = page.locator('#editor-drawer');
  await expect(page.locator('#editor-open, .footer-radio-trigger, .site-footer')).toHaveCount(0);
  await expect(drawer).toHaveAttribute('inert', '');
  await page.locator('#volume-range').focus();
  await expect(page.locator('#volume-range')).toBeFocused();
  await page.keyboard.press('Backquote');
  await expect(page.locator('#volume-range')).toBeFocused();
  await expect(drawer).toHaveAttribute('aria-hidden', 'true');
  await page.keyboard.press('Control+Backquote');
  await expect(drawer).toHaveAttribute('aria-hidden', 'false');
  await expect(page.locator('#editor-email')).toBeFocused();
  await page.locator('#editor-password').fill('SynthetischerEntwurf');
  await page.keyboard.press('Control+Backquote');
  await expect(drawer).toHaveAttribute('aria-hidden', 'true');
  await expect(page.locator('#volume-range')).toBeFocused();

  await page.keyboard.down('Control');
  await page.keyboard.down('Backquote');
  await page.keyboard.down('Backquote');
  await expect(drawer).toHaveAttribute('aria-hidden', 'false');
  await page.keyboard.up('Backquote');
  await page.keyboard.up('Control');
  await expect(page.locator('#editor-password')).toHaveValue('SynthetischerEntwurf');
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveAttribute('aria-hidden', 'true');

  // Die deutsche Akzenttaste darf als Dead-Key gemeldet werden.
  await page.dispatchEvent('body', 'keydown', { code: 'Backquote', key: 'Dead', ctrlKey: true });
  await expect(drawer).toHaveAttribute('aria-hidden', 'false');
  await page.locator('#editor-close').click();
  await page.dispatchEvent('body', 'keydown', { code: 'Backquote', key: '^', ctrlKey: true, altKey: true });
  await expect(drawer).toHaveAttribute('aria-hidden', 'true');
  await verify();
});

test('Alle sechs Besucherseiten bleiben ohne Vorschau- und Technikhinweise', async ({ page }) => {
  const verify = await isolatedPage(page, { open: true });
  await page.route('**/preview/listener-charts/**', route => route.fulfill({ json:
    route.request().url().endsWith('/settings') ? { visible: true } : { month: '2026-11', songs: [] } }));
  const internalCopy = /Firebase|Knuddels|App Check|Vorschau|Entwurf|Testbestand|lokal(?:e[nrs]?)?\b/i;
  await page.goto('/preview/');
  await expect(page.locator('#wishbox-availability')).toHaveText('Wunschbox geöffnet');
  await expect(page.locator('.preview-label, .charts-local-note')).toHaveCount(0);
  await expect(page.locator('#player-status')).toBeHidden();
  expect(await page.locator('meta[name="description"]').getAttribute('content')).not.toMatch(internalCopy);
  await expect(page.locator('#player')).toHaveAttribute('aria-label', 'Radio-Player');
  await expect(page.locator('#volume-range')).toHaveAttribute('title', 'Lautstärke: 10 %');
  for (const id of ['team', 'sendeplan', 'historie', 'hoerercharts', 'wunschbox', 'start']) {
    if (await page.locator('#menu-toggle').isVisible()) await page.locator('#menu-toggle').click();
    await page.locator(`.nav [data-page-link="${id}"]`).click();
    await expect(page.locator(id === 'start' ? '#start' : `#page-${id}`)).toBeVisible();
    if (id === 'team') {
      await expect(page.locator('.team-card')).toHaveCount(2);
      await page.locator('.team-card').first().click();
      await expect(page.locator('#team-profile-dialog')).toBeVisible();
      expect(await visitorText(page)).not.toMatch(internalCopy);
      await page.locator('#team-profile-close').click();
    }
    expect(await visitorText(page)).not.toMatch(internalCopy);
  }
  await expect(page.locator('#wishbox-submit')).toBeDisabled();
  await verify();
});

test('Fehlende Verbindungen zeigen Besuchertexte und keine internen Fehler', async ({ page }) => {
  const verify = await isolatedPage(page, { unavailable: true });
  await page.route('**/firebase-client.js', route => route.fulfill({ contentType: 'text/javascript', body:
    'export async function getRadioFirebaseClient(){throw new Error("Firebase App Check: private Testdiagnose");}' }));
  await page.goto('/preview/?firebase=live#hoerercharts');
  await expect(page.locator('#charts-feedback')).toHaveText('Die Chartstürmer sind gerade nicht erreichbar. Bitte versuche es erneut.');
  await expect(page.locator('#wishbox-status-detail')).toHaveText('Bitte versuche es später erneut.');
  expect(await visitorText(page)).not.toMatch(/Firebase|Knuddels|App Check|Testdiagnose|Vorschau|Entwurf/i);
  await expect(page.locator('#player-status')).toBeHidden();
  await expect(page.locator('#charts-retry')).toBeVisible();
  await verify();
});

test('Freigegebene Hosting-Ausgabe enthält die Homepage und ihre Navigation', async ({ page }) => {
  const verify = await isolatedPage(page);
  await page.goto('/public/');
  await expect(page).toHaveTitle('Radio MischWerk');
  await expect(page.locator('#player')).toBeVisible();
  await expect(page.locator('.nav [data-page-link]:not([hidden])')).toHaveCount(6);
  await expect(page.locator('#charts-admin-link')).toBeHidden();
  await page.goto('/public/#sendeplan');
  await expect(page.locator('#page-sendeplan')).toBeVisible();
  await verify();
});

test('Helle gemeinsame Bühne bleibt neben kurzen und unter langen Texten vollständig', async ({ page }, testInfo) => {
  const verify = await isolatedPage(page);
  await page.goto('/preview/');
  await page.evaluate(() => document.fonts.ready);
  const stage = page.locator('.stage-illustration');
  await expect.poll(() => stage.evaluate(el => el.complete && el.naturalWidth === 1609)).toBe(true);
  for (const length of ['short', 'long']) {
    await page.evaluate(length => {
      document.querySelector('#hero-title').textContent = length === 'short' ? 'Dein Radio.' : 'Musik und Geschichten aus unserem MischWerk für deinen ganzen Tag.';
      document.querySelector('.hero-copy > p').textContent = length === 'short' ? 'Schön, dass du da bist.' : 'Musik verbindet uns. '.repeat(25);
    }, length);
    // Die Bühne rechnet nach Textänderungen im nächsten Bild neu; erst den ruhigen Stand messen.
    await page.evaluate(async () => { for (let frame = 0; frame < 4; frame++) await new Promise(requestAnimationFrame); });
    const { copy, image } = await page.locator('#start').evaluate(element => ({
      copy: element.querySelector('.hero-copy').getBoundingClientRect().toJSON(),
      image: element.querySelector('.stage-illustration').getBoundingClientRect().toJSON(),
    }));
    expect(Math.abs(image.width / image.height - 1609 / 977)).toBeLessThan(.02);
    if (testInfo.project.name === 'desktop') {
      expect(image.x).toBeGreaterThanOrEqual(copy.x + copy.width);
      expect(Math.abs(image.y + image.height / 2 - copy.y - copy.height / 2)).toBeLessThanOrEqual(1);
    }
    else expect(image.y).toBeGreaterThanOrEqual(copy.y + copy.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await verify();
});
