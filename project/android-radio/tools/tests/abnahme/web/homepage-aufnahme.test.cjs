// Vorschauaufnahmen der Homepage mit synthetischen Daten; die Fälle laufen nur über capture:web.
const { test, expect } = require('../../hilfen/browser.cjs');
const path = require('node:path');
const { isolatedPage, showExampleSchedule, openTeamEditor } = require('../../hilfen/homepage.fixture.cjs');

test.beforeEach(async () => test.skip(process.env.CAPTURE_WEB_SCREENSHOTS !== 'true', 'Reine Vorschauaufnahme; läuft nur über capture:web.'));

test('Startseite als Übersichtsaufnahme', async ({ page }) => {
  const verify = await isolatedPage(page);
  await page.goto('/preview/');
  await expect(page.locator('#track-title')).toHaveText('Abendlicht');
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.resolve(__dirname, '../../../..',
    '../../build/android-radio/web-screenshots', `${test.info().project.name}.png`), fullPage: test.info().project.name !== 'desktop', animations: 'disabled' });
  await verify();
});

test('Startseite mit aktivem Informationstext', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const verify = await isolatedPage(page, { open: true, ticker: { enabled: true, speed: 48, direction: 'left',
    text: 'Willkommen bei Radio MischWerk – dein Mix aus Lieblingsmusik, neuen Entdeckungen und guter Unterhaltung. '.repeat(4) } });
  await page.goto('/preview/');
  await expect(page.locator('.ticker')).toBeVisible();
  await page.setViewportSize(testInfo.project.name === 'desktop' ? { width: 1920, height: 920 } : { width: 390, height: 844 });
  await page.evaluate(() => { location.hash = 'start'; });
  await expect(page.locator('#start')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.resolve(__dirname, '../../../..', '../../build/android-radio/web-screenshots', `start-${testInfo.project.name}-ticker.png`), fullPage: testInfo.project.name !== 'desktop', animations: 'disabled' });
  await verify();
});

test('Teamaufnahmen zeigen Auswahl und Profil mit synthetischen Daten', async ({ page }, testInfo) => {
  const verify = await isolatedPage(page);
  await page.goto('/preview/#team');
  await expect(page.locator('.team-card')).toHaveCount(2);
  await page.evaluate(() => document.fonts.ready);
  for (const image of await page.locator('.team-card-image').all()) await expect.poll(() => image.evaluate(el => el.naturalWidth)).toBeGreaterThan(0);
  const output = name => path.resolve(__dirname, '../../../..', '../../build/android-radio/web-screenshots', `team-${testInfo.project.name}-${name}.png`);
  await page.screenshot({ path: output('overview'), fullPage: testInfo.project.name !== 'desktop', animations: 'disabled' });
  await page.locator('.team-card').nth(1).click();
  await expect.poll(() => page.locator('#team-profile-image').evaluate(el => el.naturalWidth)).toBeGreaterThan(0);
  await page.screenshot({ path: output('profile'), animations: 'disabled' });
  await page.keyboard.press('Escape');
  if(testInfo.project.name==='desktop'){await openTeamEditor(page);await page.locator('#local-team-editor').screenshot({ path: output('editor'), animations: 'disabled' });}
  if (testInfo.project.name === 'desktop') {
    await page.reload();
    await page.setViewportSize({ width: 768, height: 1024 });
    await expect(page.locator('.team-card')).toHaveCount(2);
    await page.screenshot({ path: path.resolve(__dirname, '../../../..', '../../build/android-radio/web-screenshots/team-tablet-overview.png'), fullPage: true, animations: 'disabled' });
    await page.locator('.team-card').first().click();
    await expect.poll(() => page.locator('#team-profile-image').evaluate(el => el.naturalWidth)).toBeGreaterThan(0);
    await page.screenshot({ path: path.resolve(__dirname, '../../../..', '../../build/android-radio/web-screenshots/team-tablet-profile.png'), animations: 'disabled' });
  }
  await verify();
});

test('Weitere Seitenaufnahmen dokumentieren die gemeinsame Aufteilung', async ({ page }, testInfo) => {
  const verify = await isolatedPage(page, { open: true });
  await page.goto('/preview/');
  await expect(page.locator('#wishbox-availability')).toContainText('geöffnet');
  await expect(page.locator('.history-row')).toHaveCount(5);
  await page.evaluate(() => document.fonts.ready);
  for (const name of ['sendeplan', 'wunschbox', 'historie']) {
    await page.evaluate(value => { location.hash = value; }, name);
    await expect(page.locator(`[data-page-view="${name}"]`)).toBeVisible();
    if (name === 'sendeplan') {
      await expect(page.locator('.schedule-entry')).not.toHaveCount(0);
      await showExampleSchedule(page);
      await expect(page.locator('.schedule-entry')).toHaveCount(4);
    }
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.resolve(__dirname, '../../../..', '../../build/android-radio/web-screenshots', `${name}-${testInfo.project.name}.png`), fullPage: testInfo.project.name !== 'desktop', animations: 'disabled' });
    if (name === 'historie') {
      await page.getByRole('button', { name: 'Mehr sehen', exact: true }).click();
      await expect(page.locator('.history-row')).toHaveCount(10);
      await page.screenshot({ path: path.resolve(__dirname, '../../../..', '../../build/android-radio/web-screenshots', `historie-${testInfo.project.name}-expanded.png`), fullPage: true, animations: 'disabled' });
    }
  }
  await verify();
});
