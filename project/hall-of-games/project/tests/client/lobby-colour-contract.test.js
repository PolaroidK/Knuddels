const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('leitet die Lobby-Farben ausschließlich aus dem Channel-Theme ab', () => {
  const client = path.resolve(__dirname, '..', '..', 'src', 'client');
  const style = fs.readFileSync(path.join(client, 'styles', 'lobby.css'), 'utf8') + fs.readFileSync(path.join(client, 'styles', 'lobby-create.css'), 'utf8');
  const view = fs.readFileSync(path.join(client, 'app', 'lobby-view.js'), 'utf8');
  assert.doesNotMatch(style, /--game-accent/); assert.doesNotMatch(view, /accent/);
  assert.match(style, /var\(--channel-accent(?:-hover)?\)/);
});

test('zeigt technische Farbwerte als verständliche deutsche Auswahlnamen', () => {
  const options = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'client', 'app', 'lobby-options.js'), 'utf8');
  assert.match(options, /function optionLabel\(option, value\)/);
  assert.match(options, /item\.textContent = optionLabel\(option, value\)/);
  assert.match(options, /option\.labels && option\.labels\[value\]/);
});

test('zeigt Lobby-Optionen nur, wenn ihre Bedingung erfüllt ist', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'client', 'app', 'lobby-options.js'), 'utf8');
  const context = { window: {} };
  vm.runInNewContext(source, context, { filename: 'lobby-options.js' });
  const config = { options: [{ id: 'opponent', label: 'Gegner', values: ['Spieler', 'Computer'] }, { id: 'level', label: 'KI-Stärke', values: ['Leicht', 'Mittel'], when: { id: 'opponent', value: 'Computer' } }, { id: 'callShot', label: 'Ansagepflicht', type: 'toggle', when: { id: 'variant', value: 'eight-ball' } }] };
  assert.deepEqual(context.window.HogLobbyOptions.describeOptions(config, { opponent: 'Spieler', level: 'Mittel', callShot: true }, 'nine-ball'), ['Gegner: Spieler']);
  assert.deepEqual(context.window.HogLobbyOptions.describeOptions(config, { opponent: 'Computer', level: 'Mittel', callShot: true }, 'eight-ball'), ['Gegner: Computer', 'KI-Stärke: Mittel', 'Ansagepflicht']);
});

test('kennzeichnet die Spielregeln in der Lobby mit einem Fragezeichen', () => {
  const client = path.resolve(__dirname, '..', '..', 'src', 'client');
  const lobby = fs.readFileSync(path.join(client, 'lobby.html'), 'utf8');
  const styles = fs.readFileSync(path.join(client, 'styles', 'lobby.css'), 'utf8');
  assert.match(styles, /width:40px/); assert.match(lobby, /<span aria-hidden="true">\?<\/span>/);
  assert.match(lobby, /id="help-button"/);
});

test('lässt Beitretende nur noch freie persönliche Auswahlwerte wählen', () => {
  const client = path.resolve(__dirname, '..', '..', 'src', 'client');
  const options = fs.readFileSync(path.join(client, 'app', 'lobby-options.js'), 'utf8');
  const games = fs.readFileSync(path.join(client, 'app', 'lobby-participation.js'), 'utf8');
  assert.match(options, /function playerOptions\(/);
  assert.match(options, /function reserved\(/);
  assert.match(options, /!reserved\(entry, option, value\)/);
  assert.match(games, /options: options/);
});

test('öffnet Zusatzansichten als eigene gemeinsame Spiele-Popups', () => {
  const client = path.resolve(__dirname, '..', '..', 'src', 'client');
  const view = fs.readFileSync(path.join(client, 'app', 'lobby-view.js'), 'utf8');
  const panel = fs.readFileSync(path.join(client, 'lobby-panel.html'), 'utf8');
  assert.match(view, /request\('panel', \{ panel: panel \}\)/);
  assert.match(panel, /src="app\/channel-theme\.js"/);
});

test('hält die Lobby-Werkzeuge im gemeinsamen Arbeitsbereich', () => {
  const client = path.resolve(__dirname, '..', '..', 'src', 'client');
  const html = fs.readFileSync(path.join(client, 'lobby.html'), 'utf8');
  assert.match(html, /class="lobby-tools"/);
  assert.doesNotMatch(html, /01 \/ Spielaufbau|02 \/ Spielersuche|Spielkonsole/);
});

test('zeigt die Einladung beim Laden privater Vorgaben und rechnet Niederlagen lokal aus', () => {
  const client = path.resolve(__dirname, '..', '..', 'src', 'client');
  const view = fs.readFileSync(path.join(client, 'app', 'lobby-view.js'), 'utf8');
  const creation = fs.readFileSync(path.join(client, 'app', 'lobby-creation-form.js'), 'utf8');
  const html = fs.readFileSync(path.join(client, 'lobby.html'), 'utf8');
  assert.match(creation, /updateInviteVisibility\(\)/);
  assert.match(view, /Math\.max\(0, \(state\.stats\.games \|\| 0\) - \(state\.stats\.wins \|\| 0\) - \(state\.stats\.draws \|\| 0\)\)/);
  assert.match(view, /config\.help && config\.help\.intro/);
  assert.match(html, /id="stat-losses"/); assert.match(html, /id="help-text"/);
});

test('verdichtet Solo-Varianten ohne Gegner- oder Privatauswahl', () => {
  const creation = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'client', 'app', 'lobby-creation-form.js'), 'utf8');
  assert.match(creation, /function isSoloVariant\(\)/);
  assert.match(creation, /showField\('option-opponent', !isSoloVariant\(\)\)/);
  assert.match(creation, /showField\('timeout-game', !isSoloVariant\(\)\)/);
  assert.match(creation, /function canInvite\(\).*return !isSoloVariant\(\) && !computer\(\)/);
  assert.match(creation, /var privateGame = canInvite\(\) && byId\('private-game'\)\.checked/);
});

test('übernimmt die gespeicherte KI-Stärke für alle Spiel-Lobbyformate', () => {
  const creation = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'client', 'app', 'lobby-creation-form.js'), 'utf8');
  assert.match(creation, /function applyPreferredDifficulty\(byId, preference\)/);
  assert.match(creation, /\['option-level', 'option-strength'\]/);
  assert.match(creation, /easy: \['easy', 'Leicht', 'Anfänger'\]/);
  assert.match(creation, /hard: \['hard', 'Schwer', 'Stark', 'Meister'\]/);
  assert.match(creation, /applyPreferredDifficulty\(byId, preferences\.level\)/);
});

test('behält die Gegnerbedingung der KI-Stärke auch in Mehrspielerpartien bei', () => {
  const creation = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'client', 'app', 'lobby-creation-form.js'), 'utf8');
  assert.doesNotMatch(creation, /showField\('option-level', !isSoloVariant\(\)\)/);
  assert.match(creation, /if \(isSoloVariant\(\)\) \{ showField\('option-level', false\); \}/);
});

test('bietet konfigurierte Spielvarianten als Auswahlreiter an', () => {
  const client = path.resolve(__dirname, '..', '..', 'src', 'client');
  const creation = fs.readFileSync(path.join(client, 'app', 'lobby-creation-form.js'), 'utf8');
  const html = fs.readFileSync(path.join(client, 'lobby.html'), 'utf8');
  assert.match(creation, /function variantTabs\(\)/); assert.match(creation, /variant: selectedVariant/);
  assert.match(html, /id="game-variants"/); assert.match(html, /aria-label="Spielvariante"/);
});

test('nutzt den Arbeitsbereich zur Partievorbereitung und erhält die eigene Teilnahme', () => {
  const html = fs.readFileSync(path.resolve(__dirname, '../../src/client/lobby.html'), 'utf8');
  assert.ok(html.indexOf('id="game-options"') < html.indexOf('id="create-game"'));
  assert.ok(html.indexOf('id="create-game"') < html.indexOf('class="lobby-stats"'));
  assert.match(html, /<details class="lobby-stats">/);
  assert.match(html, /id="invite-error"/); assert.match(html, /id="lobby-participation" hidden/);
  assert.doesNotMatch(html, /Wartende Partien|id="refresh-games"|id="open-games"/);
});
test('kann besondere Auswahlfelder unter den einklappbaren Rundenregeln einordnen', () => {
  const client = path.resolve(__dirname, '..', '..', 'src', 'client');
  const creation = fs.readFileSync(path.join(client, 'app', 'lobby-creation-form.js'), 'utf8');
  const chess = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'backend', 'games', 'schach', 'ui', 'HogSchachLobby.js'), 'utf8');
  assert.match(fs.readFileSync(path.join(client, 'app', 'lobby-option-fields.js'), 'utf8'), /option\.type === 'toggle' \|\| option\.rule/);
  assert.match(chess, /id: 'timeMode'[^}]*rule: true/);
  assert.match(chess, /withAiLevelOption\(.*label: 'Computerstärke'.*rule: true/);
  assert.doesNotMatch(chess, /id: 'strength'/);
  assert.doesNotMatch(chess, /Dein Knuddel|id: 'colour'/);
});

test('verwendet einen kompakten Spielkopf mit einem unverzerrten Originalemblem', () => {
  const client = path.resolve(__dirname, '../../src/client');
  const html = fs.readFileSync(path.join(client, 'lobby.html'), 'utf8');
  const style = fs.readFileSync(path.join(client, 'styles/lobby.css'), 'utf8');
  assert.equal((html.match(/hall-of-games-emblem-silver-v3\.png/g) || []).length, 1);
  assert.match(style, /object-fit:contain/);
  assert.match(html, /aria-label="Rangliste"/); assert.match(html, /aria-label="Schließen"/);
  assert.match(style, /max-width:560px/); assert.match(style, /overflow-y:auto/);
});
