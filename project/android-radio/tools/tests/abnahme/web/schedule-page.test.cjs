// Sendeplanseite.
const { test, expect } = require('../../hilfen/browser.cjs');
const { isolatedPage, showExampleSchedule } = require('../../hilfen/homepage.fixture.cjs');

test('Sendeplan verbindet Sendung und Moderation und erhält die Tages- und Wochenauswahl', async ({ page }) => {
  const verify = await isolatedPage(page);
  await page.goto('/preview/#sendeplan');
  await expect(page.locator('.schedule-entry')).not.toHaveCount(0);
  await showExampleSchedule(page);
  await expect(page.locator('.schedule-entry')).toHaveCount(4);
  const live = page.locator('.schedule-entry').filter({ hasText: 'Feierabend im MischWerk' });
  await expect(live.locator('.schedule-program')).toContainText('Beispielmoderation');
  await expect(live.locator('.schedule-time')).toHaveText('16:00 – 18:00 Uhr');
  expect(await live.locator('.schedule-topic').evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(18);
  expect(await live.locator('.schedule-moderator').evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
  const today = await page.locator('#day-title').textContent();
  await expect(page.locator('#day-next')).toBeVisible();
  await page.locator('#day-next').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#day-title')).not.toHaveText(today);
  await page.locator('#day-previous').click();
  await expect(page.locator('#day-title')).toHaveText(today);
  await page.locator('#week-next').click();
  await expect(page.locator('#week-title')).toHaveText('Künftige Woche');
  await page.locator('#week-previous').click();
  await expect(page.locator('#week-title')).toHaveText('Aktuelle Woche');
  await expect(page.locator('.schedule-entry')).not.toHaveCount(0);
  await verify();
});
