const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function create() {
  const context = { HOG: { game: {}, core: {} } };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../../src/backend/core/HogPlayerColours.js'), 'utf8'), context);
  const root = path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'knuddelpfade', 'domain');
  ['KnuddelpfadeTiles.js', 'KnuddelpfadeMatch.js', 'KnuddelpfadeComputer.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file }));
  const tiles = context.HOG.game.createKnuddelpfadeTiles();
  return { tiles, match: context.HOG.game.createKnuddelpfadeMatch(tiles, { next: () => 0.37 }), computer: context.HOG.game.createKnuddelpfadeComputer(tiles, { next: () => 0.37 }) };
}

test('richtet zwei bis vier Knuddel auf unterschiedlichen Bretträndern ein', () => {
  const { match } = create();
  const game = match.start([{ id: 1, nick: 'Alex', colour: 'red' }, { id: 2, nick: 'Bea', colour: 'blue' }, { id: 3, nick: 'Chris', colour: 'yellow' }, { id: 4, nick: 'Dana', colour: 'green' }]).game;
  assert.equal(game.players.length, 4); assert.equal(game.players[0].x + ':' + game.players[0].y, '0:5'); assert.equal(game.players[1].x + ':' + game.players[1].y, '5:0'); assert.equal(game.players[0].hand.length, 3);
});

test('erhält alle acht Lobbyfarben und vergibt doppelte Farben eindeutig', () => {
  for (const colour of ['red', 'yellow', 'blue', 'green', 'orange', 'purple', 'pink', 'turquoise']) {
    const { match } = create(), game = match.start([{ id: 1, nick: 'Anna', colour }, { id: 2, nick: 'Ben', colour }]).game;
    assert.equal(game.players[0].colour, colour);
    assert.notEqual(game.players[1].colour, colour);
    assert.equal(match.snapshot(game, 1).players[0].colour, colour);
  }
});

test('überspringt nach Aufgabe den ausgeschiedenen aktiven Spieler', () => {
  const { match } = create(), game = match.start([{ id: 1, nick: 'Anna' }, { id: 2, nick: 'Ben' }, { id: 3, nick: 'Cara' }]).game;
  match.resign(1); assert.equal(game.players[game.turnIndex].id, '2'); assert.ok(match.resign(1).error);
});

test('gibt nur ausgeschiedene Spielende frei und erhält neue Partien beim Entfernen der alten', () => {
  const {match}=create(), old=match.start([{id:1,nick:'Anna'},{id:2,nick:'Ben'},{id:3,nick:'Cara'}]).game;
  assert.equal(match.release(1),false); match.resign(1); assert.equal(match.release(1),true);
  assert.equal(match.activeGameCount(),1); assert.equal(match.getGame(2),old);
  const next=match.start([{id:1,nick:'Anna'},{id:4,nick:'Dana'}]).game;
  assert.ok(next); assert.equal(match.activeGameCount(),2);
  match.resign(2); match.remove(old); assert.equal(match.getGame(1),next); assert.equal(match.activeGameCount(),1);
});

test('dreht Wegkacheln serverautoritatv und zieht eine neue Kachel nach', () => {
  const { match } = create(); const game = match.start([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Bea' }]).game;
  game.players[0].hand = ['tile-01'];
  const result = match.place(1, 0, 1);
  assert.equal(result.error, undefined); assert.equal(game.board['0:5'].rotation, 1); assert.equal(game.players[0].hand.length, 1);
});

test('lässt Knuddel am offenen Rand ausscheiden und bestimmt den letzten Knuddel als Sieger', () => {
  const { tiles, match } = create(); const game = match.start([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Bea' }]).game;
  game.players[0].x = 0; game.players[0].y = 0; game.players[0].entry = 5; game.players[0].hand = [tiles.templates().filter((template) => tiles.exit({ template, rotation: 0 }, 5) < 2 || tiles.exit({ template, rotation: 0 }, 5) > 5)[0]];
  match.place(1, 0, 0);
  assert.equal(game.players[0].alive, false); assert.equal(game.phase, 'finished'); assert.equal(game.winner, '2');
});

test('versteckt gegnerische Kacheln, liefert aber die eigene Hand und geprüfte Figurvorlagen im Client', () => {
  const { match } = create(); const game = match.start([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Bea' }]).game;
  const view = match.snapshot(game, 1); const root = path.resolve(__dirname, '..', '..', '..', 'src');
  assert.equal(view.hand.length, 3); assert.equal(view.players[1].hand, undefined);
  assert.equal(view.hand[0].connections.length, 8); assert.match(view.hand[0].template, /^tile-\d{2}$/);
  assert.match(fs.readFileSync(path.join(root, 'client', 'games', 'knuddelpfade', 'app', 'knuddelpfade-board.js'), 'utf8'), /assets\/figures\/full\/knuddel-/);
  assert.match(fs.readFileSync(path.join(root, 'client', 'games', 'knuddelpfade', 'index.html'), 'utf8'), /channel-theme\.js/);
});

test('zeigt Start-Knuddel innerhalb ihres Felds und dreht Wegkacheln auch per Rechtsklick', () => {
  const root = path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuddelpfade');
  const board = fs.readFileSync(path.join(root, 'app', 'knuddelpfade-board.js'), 'utf8');
  const game = fs.readFileSync(path.join(root, 'app', 'knuddelpfade-game.js'), 'utf8');
  const styles = fs.readFileSync(path.join(root, 'styles', 'knuddelpfade.css'), 'utf8');
  assert.match(board, /function positionPawn\(pawn\) \{ pawn\.style\.left = '50%'; pawn\.style\.top = '50%'; \}/);
  assert.match(game, /card\.onpointerdown = function \(event\) \{ if \(event\.button !== 2\) \{ return; \} secondaryHandled = true; rotateBySecondaryInput\(event\); \}/);
  assert.match(game, /card\.oncontextmenu = function \(event\) \{ event\.preventDefault\(\); if \(!secondaryHandled\) \{ rotateBySecondaryInput\(event\); \} \}/);
  assert.match(styles, /width:min\(100%,min\(62vh,640px\)\)/);
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'index.html'), 'utf8'), /WEGE LEGEN · NICHT DEN RAND TREFFEN/);
});

test('liefert alle gemeinsamen Spielknuddel auf einer einheitlichen transparenten Leinwand aus', () => {
  const figures = path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'assets', 'figures', 'full');
  fs.readdirSync(figures).filter((file) => /^knuddel-[a-z]+(?:-king)?\.png$/.test(file)).forEach((file) => {
    const png = fs.readFileSync(path.join(figures, file));
    assert.equal(png.toString('ascii', 1, 4), 'PNG');
    assert.equal(png.readUInt32BE(16), 1400, file + ' muss eine 1400px breite gemeinsame Leinwand haben');
    assert.equal(png.readUInt32BE(20), 1400, file + ' muss eine 1400px hohe gemeinsame Leinwand haben');
  });
});

test('erkennt rotationssymmetrische Wegkacheln als eine oder zwei wirksame Lagen', () => {
  const { tiles } = create();
  const distinctRotations = (template) => new Set(Array.from({ length: 4 }, (_, rotation) => Array.from({ length: 8 }, (unused, entry) => tiles.exit({ template, rotation }, entry)).join(','))).size;
  assert.equal(distinctRotations('tile-01'), 1);
  assert.equal(distinctRotations('tile-10'), 2);
  assert.equal(distinctRotations('tile-02'), 4);
  const game = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuddelpfade', 'app', 'knuddelpfade-game.js'), 'utf8');
  assert.match(game, /function availableRotations\(tile\)/);
  assert.match(game, /options\[\(current \+ 1\) % options\.length\]/);
});

test('erzeugt den 35er-Satz ohne Drehdoppelungen und teilt ohne Doppelung aus', () => {
  const { tiles, match } = create(); const game = match.start([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Bea' }]).game;
  const dealt = game.players.reduce((all, player) => all.concat(player.hand), []);
  assert.equal(tiles.templates().length, 35); assert.equal(new Set(dealt).size, dealt.length); assert.equal(game.deck.length, 29);
  tiles.templates().forEach((template) => { for (let rotation = 0; rotation < 4; rotation += 1) { tiles.connections(template).forEach((exit, entry) => { const rotatedEntry = (entry + rotation * 2) % 8; assert.equal(tiles.exit({ template, rotation }, rotatedEntry), (exit + rotation * 2) % 8); }); } });
});

test('liefert für jede Pfadstrecke Ein- und Ausgang an den Client', () => {
  const { match } = create(); const game = match.start([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Bea' }]).game;
  game.players[0].hand = ['tile-01']; match.place(1, 0, 0);
  const view = match.snapshot(game, 1);
  assert.ok(view.lastMove.trace.length); assert.equal(typeof view.lastMove.trace[0].entry, 'number'); assert.equal(typeof view.lastMove.trace[0].exit, 'number'); assert.equal(view.board[0].connections.length, 8);
});

test('lässt die KI auf jeder Stufe einen sicheren Wegzug wählen', () => {
  ['easy', 'medium', 'hard'].forEach((level) => {
    const { match, computer } = create(), game = match.start([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'KI', computer: true }]).game;
    const bot = game.players[1], choice = computer.choose(game, bot, level);
    game.turnIndex = 1;
    assert.equal(match.place(bot.id, choice.index, choice.rotation).error, undefined);
    assert.equal(bot.alive, true);
  });
});

test('zeichnet Wege an jedem Feldrand rechtwinklig ein und aus', () => {
  const routeSource = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuddelpfade', 'app', 'knuddelpfade-svg-routes.js'), 'utf8');
  const nodes = [], context = { window: {}, document: { createElementNS(namespace, name) { const node = { name, attributes: {}, children: [], setAttribute(key, value) { this.attributes[key] = value; }, appendChild(child) { this.children.push(child); } }; nodes.push(node); return node; } } };
  vm.runInNewContext(routeSource, context);
  context.window.HogPathsRoutes.create({ connections: [3, 2, 1, 0, 5, 4, 7, 6] });
  const horizontal = nodes.find((node) => node.name === 'path' && node.attributes.class === 'path-route path-route-gold');
  assert.equal(horizontal.attributes.d, 'M 33.333 0 L 33.333 54.667 Q 33.333 66.667 45.333 66.667 L 100 66.667');
});

test('dreht und markiert in der Hand nur die ausgewählte Wegkachel', () => {
  const game = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuddelpfade', 'app', 'knuddelpfade-game.js'), 'utf8');
  assert.match(game, /var state = null, rotations = \[\]/);
  assert.match(game, /function selectedRotation\(\)/);
  assert.match(game, /rotations\[selected\] = options/);
  assert.match(game, /var isSelected = selected === index, tileRotation = isSelected \? selectedRotation\(\) : 0/);
  assert.match(game, /isSelected \? entryPort\(\) : null/);
});
