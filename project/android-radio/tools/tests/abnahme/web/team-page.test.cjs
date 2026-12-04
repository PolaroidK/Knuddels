// Teamseite: Ansicht, Profildialog und lokale Pflege.
const { test, expect } = require('../../hilfen/browser.cjs');
const { isolatedPage, openTeamEditor } = require('../../hilfen/homepage.fixture.cjs');

test('Lokale Teamvorschau zeigt zwei Profile und bleibt innerhalb des Viewports', async ({ page }) => {
  const verify = await isolatedPage(page);
  await page.goto('/preview/#team');
  await expect(page.locator('.team-card')).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.goto('/preview/');
  await expect(page.locator('#track-title')).toHaveText('Abendlicht');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await verify();
});

test('Sendeplanrolle zeigt keine Teampflege; die Adminansicht behält beide Bereiche', async ({ page }) => {
  test.skip(test.info().project.name==='mobile','Die Pflege erfolgt im PC-Browser; mobile Ansicht wird getrennt geprüft.');
  const verify = await isolatedPage(page);
  await page.goto('/preview/#team');
  await expect(page.locator('.team-card')).toHaveCount(2);
  await page.keyboard.press('Control+Backquote');
  await page.locator('[data-preview-role="scheduleEditor"]').click();
  await expect(page.locator('#local-team-editor')).not.toBeVisible();
  await page.evaluate(() => {
    document.getElementById('team-edit-name').value = 'Unzulässige Änderung';
    document.getElementById('team-profile-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await expect(page.locator('.team-card').first()).toContainText('Mitglied 1');
  expect(await page.evaluate(() => localStorage.getItem('radio-mischwerk.team-preview.v1'))).toBeNull();
  await page.evaluate(() => { location.hash = 'sendeplan'; });
  await expect(page.locator('#editor-edit')).toBeHidden();
  await expect(page.locator('#schedule-add')).toBeVisible();
  await page.keyboard.press('Control+Backquote');
  await page.locator('[data-preview-role="admin"]').click();
  // Ein Rollen-/Kontowechsel beendet den vorigen Schreibmodus; die neue Freigabe bleibt nutzbar.
  await expect(page.locator('body')).toHaveAttribute('data-editor-mode', 'view');
  await expect(page.locator('#schedule-add')).toBeVisible();
  await expect(page.locator('#schedule-add')).toBeVisible();
  await page.evaluate(() => { location.hash = 'team'; });
  await page.locator('.team-card').first().click();
  await expect(page.locator('#local-team-editor')).toBeVisible();
  await verify();
});

test('Teamprofile öffnen und schließen mit X, Escape und Hintergrund ohne Player-Neustart', async ({ page }) => {
  const verify = await isolatedPage(page);
  await page.goto('/preview/#team');
  const card = page.locator('.team-card').first();
  await expect(card).toBeVisible();
  const headerBefore = await page.locator('.topbar').boundingBox();
  await page.evaluate(() => {
    window.teamTestPlayer = document.getElementById('player');
    window.teamTestAudioEvents = [];
    document.addEventListener('play', () => window.teamTestAudioEvents.push('play'), true);
    document.addEventListener('pause', () => window.teamTestAudioEvents.push('pause'), true);
  });
  await card.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Mitglied 1' });
  await expect(dialog).toBeVisible();
  if (test.info().project.name === 'desktop') {
    const headerAfter = await page.locator('.topbar').boundingBox();
    expect(headerAfter.x, 'Das Profil verschiebt den Seitenkopf nicht seitlich').toBeCloseTo(headerBefore.x, 0);
    expect(headerAfter.width).toBeCloseTo(headerBefore.width, 0);
  }
  await expect(page.getByRole('button', { name: 'Profil schließen', exact: true })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  expect(await page.evaluate(() => document.getElementById('team-profile-dialog').contains(document.activeElement))).toBe(true);
  await expect(dialog).toContainText('Inhaber · Moderator');
  await page.getByRole('button', { name: 'Profil schließen', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(card).toBeFocused();
  await card.click();
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await card.click();
  await page.mouse.click(2, 2);
  await expect(dialog).not.toBeVisible();
  await expect(page.locator('.team-card')).toHaveCount(2);
  await page.locator('.team-card').nth(1).click();
  await expect(page.getByRole('dialog', { name: 'Mitglied 2' })).toBeVisible();
  await expect(page.locator('#team-profile-image')).toHaveAttribute('src', 'assets/team-profile-female.png');
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => window.teamTestPlayer === document.getElementById('player'))).toBe(true);
  expect(await page.evaluate(() => window.teamTestAudioEvents)).toEqual([]);
  await expect(page.getByText('Lerne uns kennen – öffne ein Profil.', { exact: true })).toHaveCount(0);
  await verify();
});

test('Lokale Pflege speichert Funktionen, Geschlecht und Bildvorrang über Neuladen hinweg', async ({ page }) => {
  const verify = await isolatedPage(page);
  await page.goto('/preview/#team');
  await openTeamEditor(page);
  await page.locator('#team-edit-gender').selectOption('female');
  await expect(page.locator('#team-edit-photo-preview')).toHaveAttribute('src', 'assets/team-profile-female.png');
  await page.locator('#team-edit-function').fill('Technik');
  await page.locator('#team-edit-function').press('Enter');
  await expect(page.locator('#team-edit-functions')).toContainText('Technik');
  await page.locator('#team-edit-name').fill('Testmoderation');
  await page.locator('#team-edit-about').fill('Über Musik und Überraschungen.\nGrüße aus dem Studio!');
  await page.locator('#team-edit-save').click();
  await expect(page.locator('#team-edit-feedback')).toHaveText('Profil lokal gespeichert.');
  await expect(page.locator('.team-card').first()).toContainText('Inhaber · Moderator · Technik');
  await page.reload();
  await expect(page.locator('.team-card').first()).toContainText('Testmoderation');
  await page.locator('.team-card').first().click();
  await expect(page.locator('#team-profile-dialog')).toContainText('Grüße aus dem Studio!');
  await expect(page.locator('#team-profile-image')).toHaveAttribute('src', 'assets/team-profile-female.png');
  await page.keyboard.press('Escape');
  await openTeamEditor(page);
  // Synthetisches PNG; kein privates Foto und kein externer Upload.
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
  await page.locator('#team-edit-photo').setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: png });
  await expect(page.locator('#team-edit-photo-preview')).toHaveAttribute('src', /^data:image\/png;base64,/);
  await page.locator('#team-edit-gender').selectOption('male');
  await expect(page.locator('#team-edit-photo-preview')).toHaveAttribute('src', /^data:image\/png;base64,/);
  await page.locator('#team-edit-save').click();
  await expect(page.locator('.team-card-image').first()).toHaveAttribute('src', /^data:image\/png;base64,/);
  await page.reload();
  await openTeamEditor(page);
  await expect(page.locator('#team-edit-photo-preview')).toHaveAttribute('src', /^data:image\/png;base64,/);
  await page.locator('#team-edit-photo-remove').click();
  await expect(page.locator('#team-edit-photo-preview')).toHaveAttribute('src', 'assets/team-profile-male.png');
  await page.locator('#team-edit-save').click();
  await expect(page.locator('.team-card-image').first()).toHaveAttribute('src', 'assets/team-profile-male.png');
  await page.locator('#team-edit-photo').setInputFiles({ name: 'falsch.png', mimeType: 'image/png', buffer: Buffer.from('Kein Bild') });
  await expect(page.locator('#team-edit-feedback')).not.toBeEmpty();
  await expect(page.locator('#team-edit-save')).toBeEnabled();
  await expect(page.locator('#team-edit-photo-preview')).toHaveAttribute('src', 'assets/team-profile-male.png');
  await page.locator('#team-edit-gender').selectOption('unspecified');
  await expect(page.locator('#team-edit-photo-preview')).toHaveAttribute('src', 'assets/team-profile-placeholder.png');
  await page.keyboard.press('Control+Backquote');
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('[data-preview-role="unauthorized"]').click();
  await page.locator('#editor-close').click();
  await expect(page.locator('#local-team-editor')).not.toBeVisible();
  await verify();
});

test('Mitglieder lassen sich ergänzen und nach Bestätigung entfernen; Fehler melden keinen Speichererfolg', async ({ page }) => {
  const verify = await isolatedPage(page);
  await page.goto('/preview/#team');
  await openTeamEditor(page);
  await page.locator('#team-edit-new').click();
  await page.locator('#team-edit-name').fill('Weiteres Mitglied');
  await page.locator('#team-edit-gender').selectOption('female');
  await page.locator('#team-edit-function').fill('Redakteur');
  await page.locator('#team-edit-save').click();
  await expect(page.locator('.team-card')).toHaveCount(3);
  await expect(page.locator('.team-card').last()).toContainText('Redakteur');
  await page.locator('#team-edit-remove').click();
  await page.locator('#team-edit-confirm-cancel').click();
  await expect(page.locator('.team-card')).toHaveCount(3);
  await page.locator('#team-edit-remove').click();
  await page.locator('#team-edit-confirm-remove').click();
  await expect(page.locator('.team-card')).toHaveCount(2);
  await page.locator('#team-edit-name').fill('Mitglied 2');
  await page.locator('#team-edit-save').click();
  await expect(page.locator('#team-edit-feedback')).toContainText('eigenen Namen');
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('Voll', 'QuotaExceededError'); }; });
  await page.locator('#team-edit-name').fill('Neuer Name');
  await page.locator('#team-edit-save').click();
  await expect(page.locator('#team-edit-feedback')).toContainText('nicht gespeichert');
  await expect(page.locator('.team-card').first()).toContainText('Mitglied 1');
  await verify();
});

test('Teamfehler und leere Liste bleiben sichtbar, ohne einen erfolgreichen Abruf vorzutäuschen', async ({ page }) => {
  const verify = await isolatedPage(page);
  await page.goto('/preview/#team');
  await expect(page.locator('.team-card')).toHaveCount(2);
  await page.evaluate(() => { localStorage.setItem('radio-mischwerk.team-preview.v1', '{kaputt'); window.dispatchEvent(new Event('radio:team-refresh')); });
  await expect(page.locator('#team-status')).toContainText('nicht erreichbar');
  // Der letzte bestätigte Stand bleibt bei einem Abruffehler sichtbar.
  await expect(page.locator('.team-card')).toHaveCount(2);
  await page.evaluate(() => {
    localStorage.setItem('radio-mischwerk.team-preview.v1', JSON.stringify({ version: 1, revision: 1, moderators: [] }));
    window.dispatchEvent(new Event('radio:team-refresh'));
  });
  await expect(page.locator('#team-status')).toContainText('bald vor');
  await expect(page.locator('.team-card')).toHaveCount(0);
  await verify();
});

test('Bis zu 50 Teamkarten, lange Profile und kurze Querformatfenster bleiben responsiv', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Die Größenmatrix läuft einmal im Desktop-Projekt.');
  test.setTimeout(60_000);
  const verify = await isolatedPage(page);
  await page.addInitScript(() => localStorage.setItem('radio-mischwerk.team-preview.v1', JSON.stringify({
    version: 1, revision: 1, moderators: Array.from({ length: 50 }, (_, index) => ({
      id: String(index), nick: `Mitglied ${index + 1} mit einem langen Namen`,
      functions: ['Moderator', 'Programmgestaltung mit langem Funktionsnamen'],
      about: 'Eine längere Vorstellung. '.repeat(70), music: 'Lieblingsmusik '.repeat(20), gender: index % 2 ? 'female' : 'male',
    })),
  })));
  await page.goto('/preview/#team');
  await expect(page.locator('.team-card')).toHaveCount(50);
  await expect(page.locator('#track-title')).toHaveText('Abendlicht');
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [[320, 568], [360, 640], [390, 844], [600, 800], [768, 1024], [1024, 768], [1440, 1100], [1920, 1080], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await page.locator('#volume-range').evaluate(el => { el.value = '100'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await expect(page.locator('#volume-value')).toHaveText('100 %');
    const volumeLayout = await page.locator('#volume-value').evaluate(el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return { lines: new Set(Array.from(range.getClientRects(), rect => rect.top)).size,
        right: el.getBoundingClientRect().right, availableRight: el.parentElement.getBoundingClientRect().right };
    });
    expect(volumeLayout.lines, `${width}: 100 % bleiben in einer Zeile`).toBe(1);
    expect(volumeLayout.right).toBeLessThanOrEqual(volumeLayout.availableRight + 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}: Seitenbreite`).toBe(true);
    const box = await page.locator('.team-card').first().boundingBox();
    const available=await page.locator('.team-selection').boundingBox();
    expect(box.x+box.width).toBeLessThanOrEqual(available.x+available.width+1);
    if(width>1440)expect(box.width,'Breite Karten nutzen die verfügbare Spalte').toBeGreaterThan(240);
    await page.locator('.team-card').last().click();
    const scrollBefore = await page.evaluate(() => scrollY);
    expect(scrollBefore, `${width}: viele Mitglieder verlängern die ganze Seite`).toBeGreaterThan(0);
    expect(await page.locator('#page-team').evaluate(el => el.scrollHeight-el.clientHeight), 'Kein innerer Scrollbereich für die Teamauswahl').toBeLessThanOrEqual(1);
    const bounds = await page.locator('#team-profile-dialog').boundingBox();
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.y).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(height);
    expect(await page.locator('#team-profile-content').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.locator('#team-profile-content').evaluate(el => { el.scrollTop = el.scrollHeight; });
    await expect(page.getByRole('button', { name: 'Profil schließen', exact: true })).toBeInViewport();
    await page.locator('#team-profile-close').click();
    expect(await page.evaluate(() => scrollY)).toBeCloseTo(scrollBefore, 0);
  }
  await verify();
});
