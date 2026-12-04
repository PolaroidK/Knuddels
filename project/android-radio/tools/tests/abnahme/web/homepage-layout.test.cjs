// Seitenübergreifende Fensteraufteilung mit und ohne Lauftext.
const { test, expect } = require('../../hilfen/browser.cjs');
const { isolatedPage } = require('../../hilfen/homepage.fixture.cjs');

test('Gemeinsame Seitenaufteilung nutzt große Fenster ohne unnötigen Seitenlauf', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Die Fenstergrößen werden einmal geprüft.');
  test.setTimeout(60_000);
  const verify = await isolatedPage(page, { open: true });
  await page.goto('/preview/');
  await expect(page.locator('#wishbox-availability')).toContainText('geöffnet');
  await expect(page.locator('.history-row')).toHaveCount(5);
  await page.evaluate(() => document.fonts.ready);
  const player = await page.locator('#player').elementHandle();
  for (const [width, height] of [[1920, 1080], [1440, 900], [1366, 768], [1024, 768], [1440, 650]]) {
    await page.evaluate(() => { location.hash = 'start'; });
    await expect(page.locator('#start')).toBeVisible();
    await page.setViewportSize({ width, height });
    for (const name of ['start', 'team', 'wunschbox', 'sendeplan', 'historie']) {
      await page.evaluate(value => { location.hash = value; }, name);
      const view = page.locator(`[data-page-view="${name}"]`);
      await expect(view).toBeVisible();
      if (name === 'team') {
        await expect(page.locator('.team-card')).toHaveCount(2);
        const teamLayout = await page.locator('.team-layout').evaluate(el => {
          const heading = el.querySelector('.team-heading').getBoundingClientRect();
          const cards = el.querySelector('.team-selection').getBoundingClientRect();
          return { gap:cards.left-heading.right,below:cards.top-heading.bottom };
        });
        if (width > 1000) expect(teamLayout.gap, 'Teamkarten stehen wie bei der Historie rechts neben dem Text').toBeGreaterThanOrEqual(40);
        else expect(teamLayout.below, 'Schmale Ansichten stellen Karten unter die Überschrift').toBeGreaterThanOrEqual(28);
      }
      if (name === 'sendeplan') {
        await expect(page.locator('.schedule-entry')).not.toHaveCount(0);
        await expect(page.locator('#sendeplan-title')).toHaveText('Dein Sendeplan für die ganze Woche.');
        const alignment = await page.locator('#sendeplan-title').evaluate(title => {
          const selectors = document.querySelector('.schedule-selectors');
          const content = document.getElementById('schedule-editor-content').getBoundingClientRect();
          const intro = document.querySelector('.schedule-head').getBoundingClientRect();
          const cards = [...selectors.children].map(el => el.getBoundingClientRect());
          return { textAlign: getComputedStyle(title).textAlign,
            contentGap: content.left - intro.right,
            belowIntro: content.top - intro.bottom,
            cardGap: cards[1].left > cards[0].left ? cards[1].left - cards[0].right : cards[1].top - cards[0].bottom };
        });
        expect(alignment.textAlign).toBe('left');
        if (width > 1000) expect(alignment.contentGap, 'Programmliste steht rechts neben der Einleitung').toBeGreaterThanOrEqual(40);
        else expect(alignment.belowIntro, 'Auf schmalen Geräten folgt die Programmliste unter der Einleitung').toBeGreaterThanOrEqual(28);
        expect(alignment.cardGap).toBeGreaterThanOrEqual(22);
      }
      const layout = await view.evaluate(el => ({
        bodyOverflow: document.documentElement.scrollHeight - innerHeight,
        horizontalOverflow: document.documentElement.scrollWidth - innerWidth,
        pageOverflow: el.scrollHeight - el.clientHeight,
        requiredOverflow: el.id === 'start' ? Math.max(0,
          Math.max(...Array.from(el.children, child => child.getBoundingClientRect().bottom)) + scrollY
          + parseFloat(getComputedStyle(el).paddingBottom)
          + parseFloat(getComputedStyle(document.querySelector('main')).paddingBottom) - innerHeight) : 0,
      }));
      if (width >= 1200 && name !== 'team' && (name !== 'historie' || height >= 900)) {
        expect(layout.bodyOverflow, `${width} × ${height}, ${name}: nur notwendiger Seitenlauf`).toBeLessThanOrEqual(layout.requiredOverflow + 1);
      }
      expect(layout.horizontalOverflow, `${width} × ${height}, ${name}: Fensterbreite`).toBeLessThanOrEqual(1);
      expect(layout.pageOverflow, `${width} × ${height}, ${name}: Inhalt passt`).toBeLessThanOrEqual(1);
      if (name === 'wunschbox') {
        expect(await page.locator('.wishbox-form').evaluate(form => [...form.querySelectorAll('input')].every(input => {
          const box = input.getBoundingClientRect();
          return box.right <= form.getBoundingClientRect().right + 1 && box.width > 0;
        })), 'Beide Eingaben bleiben innerhalb des Formulars').toBe(true);
      }
      if (name === 'historie' && height >= 900) {
        expect(await page.locator('#history-table-scroll').evaluate(el => el.scrollHeight - el.clientHeight), 'Fünf normale Titel bleiben vollständig sichtbar').toBeLessThanOrEqual(1);
        const aligned = await page.locator('.history-table').evaluate(table => {
          const headers = [...table.querySelectorAll('th')];
          return [...table.querySelectorAll('tbody .history-row')].every(row => [...row.cells].every((cell, i) =>
            Math.abs(cell.getBoundingClientRect().left - headers[i].getBoundingClientRect().left) <= 1 &&
            Math.abs(cell.getBoundingClientRect().width - headers[i].getBoundingClientRect().width) <= 1));
        });
        expect(aligned, 'Kopf und Zeilen verwenden dieselben Tabellenspalten').toBe(true);
        const positions = await page.locator('.history-layout').evaluate(el => {
          const intro = el.querySelector('.history-head').getBoundingClientRect();
          const list = el.querySelector('.history-card').getBoundingClientRect();
          return { gap: list.left - intro.right, offset: Math.abs(list.top - intro.top) };
        });
        expect(positions.gap, 'Songliste steht mit Luft rechts neben dem Einleitungstext').toBeGreaterThanOrEqual(40);
        expect(positions.offset).toBeLessThanOrEqual(1);
      }
      await expect(page.locator('#editor-open, .footer-radio-trigger')).toHaveCount(0);
      expect(await player.evaluate(el => el === document.getElementById('player'))).toBe(true);
    }
  }
  await verify();
});

for (const motion of ['no-preference', 'reduce']) {
  test(`Aktiver Informationstext hält Seiten und Player innerhalb der Fensterbreite (${motion})`, async ({ page }, testInfo) => {
    test.setTimeout(60_000);
    await page.emulateMedia({ reducedMotion: motion });
    const verify = await isolatedPage(page, { open: true, ticker: { enabled: true, speed: 48, direction: 'left',
      text: 'Willkommen bei Radio MischWerk – dein Mix aus Lieblingsmusik, neuen Entdeckungen und guter Unterhaltung. '.repeat(4) } });
    await page.goto('/preview/');
    await expect(page.locator('.ticker')).toBeVisible();
    await expect(page.locator('#wishbox-availability')).toContainText('geöffnet');
    const sizes = testInfo.project.name === 'desktop' ? [[1920, 920], [1440, 900], [1024, 768], [1440, 650]] : [[390, 844], [768, 1024]];
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      for (const name of ['start', 'team', 'wunschbox', 'sendeplan', 'historie']) {
        await page.evaluate(value => { location.hash = value; }, name);
        await expect(page.locator(`[data-page-view="${name}"]`)).toBeVisible();
        if (name === 'team') {
          expect(await page.locator('#page-team').evaluate(el => el.scrollHeight-el.clientHeight), `${width} × ${height}: Team ohne innere Scrollfläche`).toBeLessThanOrEqual(1);
        }
        if (name === 'wunschbox' && width >= 1200 && testInfo.project.name === 'desktop' && motion === 'no-preference') {
          expect(await page.locator('#page-wunschbox').evaluate(el => el.scrollHeight - el.clientHeight),
            `${width} × ${height}: Wunschbox passt mit aktivem Lauftext`).toBeLessThanOrEqual(1);
          expect(await page.evaluate(()=>document.documentElement.scrollHeight-innerHeight),
            `${width} × ${height}: Wunschbox ohne unnötigen Seitenlauf`).toBeLessThanOrEqual(1);
        }
        const bounds = await page.evaluate(() => {
          const player = document.getElementById('player').getBoundingClientRect();
          const header = document.querySelector('.topbar').getBoundingClientRect();
          return { width: innerWidth, usableWidth: document.querySelector('main').getBoundingClientRect().right, total: document.documentElement.scrollWidth, main: document.querySelector('main').getBoundingClientRect().width,
            playerLeft: player.left, playerRight: player.right, headerLeft: header.left, headerRight: header.right };
        });
        expect(bounds.total, `${width}, ${name}: kein horizontaler Seitenlauf`).toBeLessThanOrEqual(bounds.width + 1);
        expect(bounds.main).toBeLessThanOrEqual(bounds.width + 1);
        expect(bounds.playerLeft).toBeGreaterThanOrEqual(0);
        expect(bounds.playerRight).toBeLessThanOrEqual(bounds.width + 1);
        expect(Math.abs(bounds.headerLeft - (bounds.usableWidth - bounds.headerRight)), 'Seitenkopf bleibt im dauerhaft reservierten Scrollleistenraum zentriert').toBeLessThanOrEqual(2);
        await expect(page.locator('#editor-open, .footer-radio-trigger')).toHaveCount(0);
      }
    }
    await verify();
  });
}
