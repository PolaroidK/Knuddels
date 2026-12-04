// Stufe 4: Abnahme des gebauten Stands (vorher npm run build) in der Channel-Oberfläche der gemeinsamen
// Emulator-Laufzeit mit Microsoft Edge. Geprüft wird nur, was AppRunner-Tests nicht zeigen: echter Client im
// Browser, Versionsangabe, Bedienung der Headerbar und Wiedereintritt in den Channel.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startChannel } = require('../../../tools/userapp-abnahme.cjs');

test('Michasecke: Gast betritt den Channel, bestellt Kaffee im Wohnzimmer und findet die Aktion nach dem Wiedereintritt vor', async t => {
  const channel = await startChannel(t, 'michasecke');
  const page = await channel.enter('Abnahmegast');
  assert.equal((await page.locator('#app-info').textContent()).trim(), `Michasecke v${channel.version}`);

  let room = await channel.view(page, '[data-living-action="coffee"]');
  assert.equal(await room.locator('#welcomeNick').textContent(), 'Abnahmegast');
  await room.locator('[data-living-action="coffee"]').click();
  await room.waitForFunction(() => document.getElementById('roomActionCount').textContent === '1 Aktionen heute');

  await page.locator('#join-btn').click();
  await channel.until(async () => (await page.locator('#join-btn').textContent()).includes('betreten'), 'Der Channel wird nicht verlassen.');
  await page.locator('#join-btn').click();
  room = await channel.view(page, '[data-living-action="coffee"]');
  await room.waitForFunction(() => document.getElementById('roomActionCount').textContent === '1 Aktionen heute');
  assert.deepEqual(channel.errors, []);
});
