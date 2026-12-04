// Stufe 4: Abnahme des gebauten Stands (vorher npm run build) in der Channel-Oberfläche der gemeinsamen
// Emulator-Laufzeit mit Microsoft Edge. Geprüft wird nur, was AppRunner-Tests nicht zeigen: echter Client im
// Browser, Versionsangabe und der Weg zweier verifizierter Nutzer über Einwilligung, Profil und Entdecken.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startChannel } = require('../../../tools/userapp-abnahme.cjs');

async function consent(channel, page, event) {
  const bar = await channel.view(page, `[data-onlymen-event="${event}"]`);
  await bar.locator(`[data-onlymen-event="${event}"]`).first().click();
  const privacy = await channel.view(page, '#acceptPrivacy');
  await privacy.locator('#acceptPrivacy').click();
  return bar;
}

test('OnlyMen: verifizierter Nutzer willigt ein und speichert seine Anzeige, ein zweiter findet sie unter Entdecken', async t => {
  const channel = await startChannel(t, 'only-men');
  const contact = await channel.enter('Abnahmekontakt', { ageVerified: true });
  assert.equal((await contact.locator('#app-info').textContent()).trim(), `OnlyMen v${channel.version}`);

  const bar = await consent(channel, contact, 'openProfileEditor');
  await channel.view(contact, '#refreshProfiles');
  await bar.locator('[data-onlymen-event="openProfileEditor"]').first().click();
  const profile = await channel.view(contact, '#profileForm');
  await profile.locator('#about').fill('Abnahme im Emulator');
  await profile.locator('#status').selectOption({ label: 'Lust auf Nachrichten' });
  await profile.locator('#save').click();

  const visitor = await channel.enter('Abnahmebesucher', { ageVerified: true });
  await consent(channel, visitor, 'openLounge');
  const lounge = await channel.view(visitor, '#refreshProfiles');
  await lounge.locator('#refreshProfiles').click();
  await lounge.locator('#cards', { hasText: 'Abnahme im Emulator' }).waitFor();
  assert.deepEqual(channel.errors, []);
});
