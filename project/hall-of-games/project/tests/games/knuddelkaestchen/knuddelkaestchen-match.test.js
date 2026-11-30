const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function create() {
  const context = { HOG: { game: {} } };
  const file = path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'knuddelkaestchen', 'domain', 'KnuddelkaestchenMatch.js');
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), context, { filename: 'KnuddelkaestchenMatch.js' });
  return context.HOG.game.createKnuddelkaestchenMatch();
}

function duel() { const match = create(); return { match, game: match.start([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Bea' }]).game }; }

test('sichtbare Spielansicht lädt das gemeinsame Channel-Theme', () => {
  const file = path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuddelkaestchen', 'index.html');
  assert.match(fs.readFileSync(file, 'utf8'), /src="\.\.\/\.\.\/app\/channel-theme\.js"/);
});

test('lädt alle Spielressourcen über die zentrale automatische Cache-Kennung', () => {
  const file = path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuddelkaestchen', 'index.html');
  const html = fs.readFileSync(file, 'utf8');
  const root = path.resolve(__dirname, '..', '..', '..');
  const build = fs.readFileSync(path.join(root, 'tools', 'buildDist.js'), 'utf8');
  const namespace = fs.readFileSync(path.join(root, 'src', 'backend', 'core', 'HogNamespace.js'), 'utf8');
  assert.doesNotMatch(html, /\?v=/);
  assert.match(build, /function releaseRevision\(\)/);
  assert.match(build, /function revisionForFile\(file, revisions\)/);
  assert.match(build, /function releasedHtmlPath\(file, revision\)/);
  assert.match(build, /rewriteClientAssets\(text, extension, revision\)/);
  assert.match(namespace, /assetRevisionFor: function \(path\)/);
  assert.match(namespace, /htmlFile: function \(path, pageData\)/);
});

test('baut das Spielbrett aus DOM-Linien und einem gleichmäßigen Punktgitter', () => {
  const root = path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuddelkaestchen');
  const game = fs.readFileSync(path.join(root, 'app', 'knuddelkaestchen-game.js'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'styles', 'knuddelkaestchen.css'), 'utf8');
  assert.match(game, /document\.createElement\('button'\)/);
  assert.match(game, /HogBoxesTransport\.move\(value\)/);
  assert.match(game, /for \(column = 0; column <= state\.size; column \+= 1\)/);
  assert.match(game, /if \(row < state\.size\) \{ board\.appendChild\(line\('v', row, column\)\); \}/);
  assert.match(css, /grid-template-columns:18px repeat\(3,minmax\(0,1fr\) 18px\)/);
  assert.doesNotMatch(game, /<canvas|CanvasRenderingContext2D/);
});

test('kennzeichnet eroberte Kästchen klar für Spieler und Computer', () => {
  const root = path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuddelkaestchen');
  const game = fs.readFileSync(path.join(root, 'app', 'knuddelkaestchen-game.js'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'styles', 'knuddelkaestchen.css'), 'utf8');
  assert.match(game, /state\.opponent\.computer/);
  assert.match(game, /\.\.\/\.\.\/assets\/figures\/full\/knuddel-/);
  assert.match(game, /ownerData\.colour/);
  assert.match(css, /\.box-owner\.colour-yellow/);
  assert.match(css, /\.box-owner\.colour-purple/);
  assert.match(css, /\.box-mascot/);
  assert.match(css, /@keyframes box-captured/);
  ['red', 'yellow', 'blue', 'green', 'orange', 'purple', 'pink', 'turquoise'].forEach((colour) => {
    assert.equal(fs.existsSync(path.join(root, '..', '..', 'assets', 'figures', 'full', 'knuddel-' + colour + '.png')), true);
  });
});

test('passt die Spielansicht ohne Seitenscrollen in das Popup', () => {
  const css = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuddelkaestchen', 'styles', 'knuddelkaestchen.css'), 'utf8');
  assert.match(css, /html,body,\.boxes-shell\{height:100%;overflow:hidden\}/);
  assert.match(css, /\.boxes-game\{display:flex;flex-direction:column;flex:1;min-height:0/);
  assert.match(css, /\.board-stage\{[^}]*container-type:size;[^}]*overflow:hidden/);
  assert.match(css, /\.dots-board\{display:grid;min-width:0;min-height:0/);
  assert.match(css, /width:min\(100%,100cqh\);height:auto;aspect-ratio:1/);
});

test('schließt ein Kästchen, zählt es und lässt den Spieler noch einmal ziehen', () => {
  const { match, game } = duel();
  ['h-0-0', 'v-0-0', 'h-1-0'].forEach((edge) => { game.edges[edge] = '2'; });
  game.turn = '1';
  const result = match.move(1, 'v-0-1');
  assert.equal(result.claimed, 1);
  assert.equal(game.players[0].score, 1);
  assert.equal(game.boxes['b-0-0'], '1');
  assert.equal(game.turn, '1');
});

test('wechselt nach einer Linie ohne Kästchen den Zug und sperrt doppelte Linien', () => {
  const { match, game } = duel();
  match.move(1, 'h-0-0');
  assert.equal(game.turn, '2');
  assert.match(match.move(2, 'h-0-0').error, /nicht verfügbar/);
  assert.match(match.move(1, 'v-0-0').error, /nicht am Zug/);
});

test('schließt mit einer Kante zwei Kästchen und spielt eine gültige Partie vollständig', () => {
  const { match, game } = duel();
  for (const edge of ['h-0-0','v-0-0','h-1-0','h-0-1','h-1-1','v-0-2']) assert.equal(match.move(game.turn, edge).error, undefined);
  const playerId = game.turn, result = match.move(playerId, 'v-0-1');
  assert.equal(result.claimed, 2); assert.equal(game.turn, playerId);
  assert.equal(game.players.find(player => player.id === playerId).score, 2);
  for (const edge of match.edgeKeys()) if (!game.edges[edge]) assert.equal(match.move(game.turn, edge).error, undefined);
  assert.equal(game.phase, 'finished'); assert.equal(game.moves, 24);
  assert.equal(game.players.reduce((sum, player) => sum + player.score, 0), 9);
  assert.ok(match.move(game.turn, 'h-0-0').error);
});

test('beendet die Partie mit Sieger oder Unentschieden, wenn das letzte Feld geschlossen wird', () => {
  const { match, game } = duel();
  match.edgeKeys().forEach((edge) => { game.edges[edge] = '1'; });
  delete game.edges['v-2-3'];
  ['b-0-0','b-0-1','b-0-2','b-1-0','b-1-1','b-1-2','b-2-0','b-2-1'].forEach((box) => { game.boxes[box] = '1'; });
  game.players[0].score = 8; game.turn = '2';
  const result = match.move(2, 'v-2-3');
  assert.equal(result.finished, true);
  assert.equal(game.phase, 'finished');
  assert.equal(game.winner, '1');
});

test('bietet nur Menschen oder den Computer als Gegner an', () => {
  const root = path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'knuddelkaestchen');
  const lobby = fs.readFileSync(path.join(root, 'ui', 'HogKnuddelkaestchenLobby.js'), 'utf8');
  const game = fs.readFileSync(path.join(root, 'HogKnuddelkaestchenGame.js'), 'utf8');
  assert.match(lobby, /values: \['Spieler', 'Computer'\]/);
  assert.match(lobby, /HOG\.core\.playerColours\.option\('standard', 'yellow'\)/);
  assert.doesNotMatch(lobby, /Allein|startSolo/);
  assert.match(game, /subtitle: '1 gegen 1 oder Computer'/);
});

test('behält die gewählte Knuddelfarbe und reserviert eine andere für den Gegner', () => {
  const match = create();
  const game = match.start([{ id: 1, nick: 'Alex', colour: 'blue' }, { id: 2, nick: 'Bea', colour: 'purple' }]).game;
  const view = match.snapshot(game, 1);
  assert.equal(view.player.colour, 'blue');
  assert.equal(view.opponent.colour, 'purple');
});
test('akzeptiert alle acht Knuddelfarben und reserviert sie für den Gegner', () => {
  ['red', 'yellow', 'blue', 'green', 'orange', 'purple', 'pink', 'turquoise'].forEach((colour) => {
    const match = create(), game = match.start([{ id: 1, nick: 'Alex', colour }, { id: 2, nick: 'Bea', colour }]).game;
    assert.equal(game.players[0].colour, colour); assert.notEqual(game.players[1].colour, colour);
  });
});

test('führt eine Computerpartie als echte Zugpartie mit Computergegner', () => {
  const match = create();
  const game = match.start([{ id: 1, nick: 'Alex' }, { id: 'computer-1', nick: 'Computer', computer: true }]).game;
  match.move(1, 'h-0-0');
  const view = match.snapshot(game, 1);
  assert.equal(view.computer, true);
  assert.equal(view.opponent.computer, true);
  assert.equal(view.turn, 'opponent');
});
