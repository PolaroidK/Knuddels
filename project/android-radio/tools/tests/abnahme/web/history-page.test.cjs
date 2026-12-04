// Titelhistorie.
const { test, expect } = require('../../hilfen/browser.cjs');
const { isolatedPage } = require('../../hilfen/homepage.fixture.cjs');

test('Titelhistorie zeigt fünf Titel, erweitert auf zehn und hält Auswahl und Player beim Aktualisieren', async ({ page }) => {
  await page.clock.install();
  await page.clock.pauseAt(new Date());
  const verify = await isolatedPage(page, { historyTitles: ['Abendlicht', 'Frischer Historientitel'] });
  await page.goto('/preview/');
  await expect(page.locator('#track-title')).toHaveText('Abendlicht');
  await expect(page).toHaveTitle('Radio MischWerk');
  if(await page.locator(".menu-button").isVisible())await page.locator(".menu-button").click();
  await page.locator('.nav [data-page-link="sendeplan"]').click();
  await expect(page.locator('#page-sendeplan')).toBeVisible();
  await expect(page.locator('#player')).toHaveCount(1);
  await page.evaluate(() => { location.hash = 'historie'; });
  await expect(page.locator('.history-row')).toHaveCount(5);
  await expect(page.locator('.history-row').first()).toContainText('Abendlicht');
  await expect(page.getByRole('heading', { name: 'Welcher Song war das gerade?', exact: true })).toBeVisible();
  await expect(page.locator('.history-row').first().locator('td')).toHaveCount(2);
  await expect(page.locator('.history-song').first().locator('.history-title')).toHaveText('Abendlicht');
  await expect(page.locator('.history-song').first().locator('.history-artist')).not.toBeEmpty();
  await expect(page.locator('#history-actions #history-status')).toBeVisible();
  expect(await page.locator('.history-title').first().evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
  expect(await page.getByRole('columnheader', { name: 'Uhrzeit', exact: true }).evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(14);
  for (const time of await page.locator('.history-time').allTextContents()) expect(time).toMatch(/^\d{2}:\d{2}$/);
  const more = page.getByRole('button', { name: 'Mehr sehen', exact: true });
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await more.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.history-row')).toHaveCount(10);
  await expect(page.locator('.history-row').last()).toContainText('Beispieltitel 9');
  await expect(page.locator('#history-more')).toHaveAttribute('aria-expanded', 'true');
  await page.clock.fastForward(5000);
  await expect(page.locator('.history-row').first()).toContainText('Frischer Historientitel');
  await expect(page.locator('.history-row')).toHaveCount(10);
  await page.evaluate(() => { location.hash = 'start'; });
  await page.evaluate(() => { location.hash = 'historie'; });
  await expect(page.locator('.history-row')).toHaveCount(10);
  await page.getByRole('button', { name: 'Weniger sehen', exact: true }).click();
  await expect(page.locator('.history-row')).toHaveCount(5);
  await expect(page.locator('#history-more')).toBeFocused();
  await expect(page.locator('#player')).toHaveCount(1);
  await verify();
});

test('Aktueller Statistiktitel bleibt im Player, auch wenn ein späterer Historienabruf nachkommt', async ({ page }) => {
  const verify = await isolatedPage(page, { historyTitles: ['Vorheriger Titel', 'Veralteter Historientitel'] });
  await page.goto('/preview/');
  await expect(page.locator('#track-title')).toHaveText('Vorheriger Titel');
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('radio:current-track', { detail: {
    title: 'Aktuelle Statistik', artist: 'MischWerk', source: 'statistics', available: true,
  } })));
  await expect(page.locator('#track-title')).toHaveText('Aktuelle Statistik');
  await expect(page.locator('#history-list')).toContainText('Veralteter Historientitel', { timeout: 7_000 });
  await expect(page.locator('#track-title')).toHaveText('Aktuelle Statistik');
  await verify();
});

test('Leere und kurze Historien brauchen keinen Mehr-Knopf; Ladefehler erhalten die geöffnete Liste', async ({ page }) => {
  await page.clock.install();
  await page.clock.pauseAt(new Date());
  const verify = await isolatedPage(page);
  let rows = [], failed = false;
  await page.route('**/history.json', route => failed ? route.fulfill({ status: 503, body: '{}' }) : route.fulfill({ json: rows }));
  await page.goto('/preview/#historie');
  await expect(page.locator('.history-empty')).toHaveText('Noch keine Titelmeldungen verfügbar.');
  await expect(page.locator('#history-more')).toBeHidden();
  const entries = count => Array.from({ length: count }, (_, i) => ({ timestamp: Math.floor(Date.now() / 1000) - 60 * (i + 1),
    metadata: { song: `Beispielband - Titel ${i + 1}` } }));
  rows = entries(3);
  await page.clock.fastForward(5000);
  await expect(page.locator('.history-row')).toHaveCount(3);
  await expect(page.locator('#history-more')).toBeHidden();
  rows = entries(10);
  await page.clock.fastForward(5000);
  await expect(page.locator('.history-row')).toHaveCount(5);
  await page.getByRole('button', { name: 'Mehr sehen', exact: true }).click();
  await expect(page.locator('.history-row')).toHaveCount(10);
  failed = true;
  await page.clock.fastForward(5000);
  await expect(page.locator('#history-status')).toContainText('momentan nicht erreichbar');
  await expect(page.locator('.history-row')).toHaveCount(10);
  await expect(page.locator('#history-more')).toHaveAttribute('aria-expanded', 'true');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await verify();
});

test('Erweiterte Historie verlängert die ganze Seite ohne Scrollfläche in der Tabelle', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Der Wechsel vom begrenzten Desktoplayout wird einmal geprüft.');
  const verify = await isolatedPage(page, { historyTitles: ['Ein besonders langer Titel mit Zusatzinformationen '.repeat(5)] });
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('/preview/#historie');
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('radio:current-track', { detail: {
    title: 'Aktueller Beispieltitel', artist: 'Beispielband', source: 'statistics', available: true,
  } })));
  await expect(page.locator('.history-row')).toHaveCount(5);
  await page.getByRole('button', { name: 'Mehr sehen', exact: true }).click();
  await expect(page.locator('.history-row')).toHaveCount(10);
  await expect(page.locator('.history-row').first()).toContainText('Zusatzinformationen');
  expect(await page.locator('#history-table-scroll').evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
  expect(await page.locator('.history-title').first().evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
  await page.getByRole('button', { name: 'Weniger sehen', exact: true }).scrollIntoViewIfNeeded();
  await expect(page.getByRole('button', { name: 'Weniger sehen', exact: true })).toBeInViewport();
  await expect(page.locator('.history-row').last()).toBeInViewport();
  await expect(page.locator('#history-actions #history-status')).toBeVisible();
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollHeight > innerHeight)).toBe(true);
  await expect(page.locator('.topbar')).not.toBeInViewport();
  await page.evaluate(() => { location.hash = 'start'; });
  await expect(page.locator('#start')).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1)).toBe(true);
  await verify();
});
