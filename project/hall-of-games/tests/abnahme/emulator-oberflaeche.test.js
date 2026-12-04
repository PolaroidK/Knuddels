// Stufe 4: Abnahme des gebauten Stands (vorher npm run build) in der Channel-Oberfläche der gemeinsamen
// Emulator-Laufzeit mit Microsoft Edge. Geprüft wird nur, was AppRunner-Tests nicht zeigen: echter Client im
// Browser, Versionsangabe und der Weg eines Spielers vom Katalog über die Lobby in eine laufende Partie.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startChannel } = require('../../../tools/userapp-abnahme.cjs');

test('Hall of Games: Spieler öffnet den Katalog, startet Knuddelminen über die Lobby und deckt ein sicheres Feld auf', async t => {
  const channel = await startChannel(t, 'hall-of-games');
  const page = await channel.enter('Abnahmespieler');
  assert.equal((await page.locator('#app-info').textContent()).trim(), `HOG v${channel.version}`);

  const bar = await channel.view(page, '#games-toolbar');
  await bar.locator('[data-catalog-open="all"]').click();
  await bar.locator('[data-game-id="knuddelminen"] .game-open').click();
  const lobby = await channel.view(page, '#lobby-create-form');
  assert.equal(await lobby.locator('#lobby-title').textContent(), 'Knuddelminen');
  await lobby.locator('#create-game').click();

  const game = await channel.view(page, '#board .mine-tile');
  assert.equal(await game.locator('#you-name').textContent(), 'Abnahmespieler');
  // Der erste Zug ist nach den Spielregeln immer sicher und deckt die Umgebung mit auf.
  await game.locator('.mine-tile[data-index="44"]').click();
  await game.locator('.mine-tile[data-index="44"].is-revealed').waitFor();
  assert.ok(Number(await game.locator('#you-score').textContent()) > 0, 'Der erste Zug zählt keine sicheren Felder.');
  assert.deepEqual(channel.errors, []);
});
