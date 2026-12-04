// Wunschboxseite in der lokalen Vorschau.
const { test, expect } = require('../../hilfen/browser.cjs');
const { isolatedPage } = require('../../hilfen/homepage.fixture.cjs');

for (const unavailable of [false, true]) {
  test(`Geschlossener oder unbekannter Wunschstatus sperrt Formular und direkten Einstieg (${unavailable})`, async ({ page }) => {
    const verify = await isolatedPage(page, { unavailable });
    await page.goto('/preview/#wunschbox');
    await expect(page.locator('#start')).toBeVisible();
    await expect(page.locator('#wish-text')).toBeDisabled();
    await expect(page.locator('#wishbox-submit')).toBeDisabled();
    await expect(page.locator('.nav [data-page-link="wunschbox"]')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.locator('#wishbox-availability')).toContainText(unavailable ? 'nicht verfügbar' : 'geschlossen');
    await verify();
  });
}

test('Offene lokale Vorschau zeigt die Wunschbox, versendet aber keine Wünsche', async ({ page }) => {
  const verify = await isolatedPage(page, { open: true });
  await page.goto('/preview/');
  await expect(page.locator('#wishbox-availability')).toContainText('geöffnet');
  if(await page.locator(".menu-button").isVisible())await page.locator(".menu-button").click();
  await page.locator('.nav [data-page-link="wunschbox"]').click();
  await expect(page.locator('#page-wunschbox')).toBeVisible();
  await expect(page.locator('.wishbox-heading h2')).toHaveText('Welcher Song darf’s für dich sein?');
  await expect(page.locator('.wishbox-heading > p')).toHaveText('Dein Musikwunsch direkt ins Studio.');
  const layout=await page.evaluate(()=>{
    const head=document.querySelector('.wishbox-heading').getBoundingClientRect();
    const form=document.querySelector('.wishbox-card').getBoundingClientRect();
    return {width:innerWidth,headRight:head.right,headBottom:head.bottom,formLeft:form.left,formTop:form.top,formWidth:form.width};
  });
  if(layout.width>1000) expect(layout.formLeft-layout.headRight).toBeGreaterThanOrEqual(40);
  else expect(layout.formTop-layout.headBottom).toBeGreaterThanOrEqual(27);
  expect(layout.formWidth).toBeGreaterThan(0);
  expect(await page.locator('.wishbox-card').evaluate(el=>el.getBoundingClientRect().right<=document.getElementById('page-wunschbox').getBoundingClientRect().right+1)).toBe(true);
  await expect(page.getByLabel('Dein Name (optional)')).toBeDisabled();
  await expect(page.locator('#wishbox-submit')).toBeDisabled();
  await expect(page.locator('#wish-text')).toBeDisabled();
  await verify();
});
