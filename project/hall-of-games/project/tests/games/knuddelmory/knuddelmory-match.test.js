const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function create(random) {
  const context = { HOG: { game: {} }, Math: Object.create(Math) };
  if (random) { context.Math.random = random; }
  const motifs = path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'knuddelmory', 'domain', 'KnuddelmoryMotifs.js');
  const file = path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'knuddelmory', 'domain', 'KnuddelmoryMatch.js');
  vm.runInNewContext(fs.readFileSync(motifs, 'utf8'), context, { filename: 'KnuddelmoryMotifs.js' });
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), context, { filename: 'KnuddelmoryMatch.js' });
  return context.HOG.game.createKnuddelmoryMatch(random);
}
function joined(size) { const match = create(() => .37); const game = match.start([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Bea' }], size).game; return { match, game }; }
function pair(game, motif) { return game.cards.filter((card) => card.motif === motif).map((card) => card.index); }

test('die sichtbare Spielansicht lädt das gemeinsame Channel-Theme', () => {
  const file = path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuddelmory', 'index.html');
  assert.match(fs.readFileSync(file, 'utf8'), /src="\.\.\/\.\.\/app\/channel-theme\.js"/);
});

test('nutzt die verfügbare Spielfläche in großen Popupfenstern', () => {
  const root = path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuddelmory');
  const css = fs.readFileSync(path.join(root, 'styles', 'knuddelmory.css'), 'utf8'), html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(css, /#game\s*\{[^}]*display:\s*flex;[^}]*flex:\s*1 1 auto;[^}]*width:\s*calc\(100% - clamp\(12px, 2vw, 32px\)\)[^}]*min-height:\s*0/s);
  assert.match(css, /\.memory-table\s*\{[^}]*flex:\s*1 1 auto;[^}]*grid-template-columns:\s*minmax\(0, 1fr\)/s);
  assert.doesNotMatch(css, /pair-stack/);
  assert.doesNotMatch(html, /pair-stack|your-pairs|opponent-pairs/);
  assert.match(css, /\.memory-hud \[hidden\]\s*\{\s*display:\s*none;/);
});

test('passt alle drei Spielfeldgrößen ohne feste Leerhöhe in das Popup ein', () => {
  const root = path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuddelmory');
  const css = fs.readFileSync(path.join(root, 'styles', 'knuddelmory.css'), 'utf8');
  const game = fs.readFileSync(path.join(root, 'app', 'knuddelmory-game.js'), 'utf8');
  assert.match(css, /body\s*\{[^}]*height:\s*100%[^}]*overflow:\s*hidden/s);
  assert.match(css, /\.memory-table\s*\{[^}]*min-height:\s*0/s);
  assert.match(css, /\.memory-grid\s*\{[^}]*grid-template-columns:\s*repeat\(8, minmax\(0, 1fr\)\)[^}]*width:\s*100%[^}]*height:\s*auto/s);
  assert.match(css, /\.memory-grid\.small\s*\{[^}]*grid-template-columns:\s*repeat\(4, minmax\(0, 1fr\)\)[^}]*grid-template-rows:\s*repeat\(4, minmax\(0, 1fr\)\)[^}]*aspect-ratio:\s*1 \/ 1/s);
  assert.match(css, /\.memory-grid\.small \.memory-card\s*\{[^}]*width:\s*100%/s);
  assert.match(css, /\.memory-grid\.normal\s*\{[^}]*grid-template-rows:\s*repeat\(4, minmax\(0, 1fr\)\)[^}]*aspect-ratio:\s*2 \/ 1/s);
  assert.match(css, /\.memory-grid\.large\s*\{[^}]*grid-template-rows:\s*repeat\(6, minmax\(0, 1fr\)\)[^}]*aspect-ratio:\s*4 \/ 3/s);
  assert.match(css, /@media \(max-width: 600px\)[\s\S]*?\.memory-grid\.small\s*\{[^}]*width:\s*min\(100%, var\(--cards-height\)\)[^}]*height:\s*auto/);
  assert.match(css, /@media \(max-width: 600px\)[\s\S]*?\.memory-grid\.normal\s*\{[^}]*repeat\(4, minmax\(0, 1fr\)\)[^}]*repeat\(8, minmax\(0, 1fr\)\)[^}]*aspect-ratio:\s*1 \/ 2/);
  assert.match(css, /@media \(max-width: 600px\)[\s\S]*?\.memory-grid\.large\s*\{[^}]*repeat\(6, minmax\(0, 1fr\)\)[^}]*repeat\(8, minmax\(0, 1fr\)\)[^}]*aspect-ratio:\s*6 \/ 8/);
  assert.match(css, /@media \(max-height: 540px\) and \(orientation: landscape\)/);
  assert.doesNotMatch(css, /calc\(133\.333vh - 300px\)|calc\(200vh - 460px\)/);
  assert.match(game, /sizeClass = next\.size === 'small' \|\| next\.size === 'large' \? next\.size : 'normal'/);
  assert.doesNotMatch(game, /function stack\(|your-pairs|opponent-pairs/);
  assert.match(game, /function enablePopupResize\(\)/);
  assert.match(game, /String\(frame\.getAppViewMode\(\)\)\.toUpperCase\(\)/);
  assert.match(game, /mode === 'POPUP' && frame\.setResizable/);
  assert.match(game, /frame\.setResizable\(true\)/);
});

test('priorisiert die Kartenrückseite und lädt Vorderseiten erst beim Aufdecken', () => {
  const root = path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuddelmory', 'app');
  const source = fs.readFileSync(path.join(root, 'knuddelmory-game.js'), 'utf8');
  const motifs = fs.readFileSync(path.join(root, 'knuddelmory-motifs.js'), 'utf8');
  const catalog = fs.readFileSync(path.resolve(root, '..', '..', '..', '..', 'backend', 'games', 'knuddelmory', 'domain', 'KnuddelmoryMotifs.js'), 'utf8');
  const html = fs.readFileSync(path.join(root, '..', 'index.html'), 'utf8');
  assert.match(source, /function imageFor\(motif\)/);
  assert.match(source, /image\.src = HogMemoryMotifs\.source\(motif\)/);
  assert.doesNotMatch(source, /function preloadCards\(/);
  assert.match(catalog, /james-green-billiard/);
  assert.match(catalog, /purple-female-celebration/);
  assert.match(catalog, /turquoise-trans-celebration/);
  assert.match(motifs, /assets\/cards\/scenes\/.*\.webp/);
  assert.match(html, /rel="preload" as="image" href="assets\/cards\/backs\/card-back-violet-gold\.webp"/);
  assert.equal(fs.readdirSync(path.resolve(root, '..', 'assets', 'cards', 'scenes')).filter((name) => name.endsWith('.webp')).length, 64);
});

test('rendert Kartenfronten und violett-goldene Rückseiten in allen drei Feldgrößen vollständig', () => {
  const root = path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuddelmory');
  const css = fs.readFileSync(path.join(root, 'styles', 'knuddelmory.css'), 'utf8');
  const cardBack = fs.readFileSync(path.join(root, 'styles', 'knuddelmory-card-back.css'), 'utf8');
  assert.match(css, /\.memory-grid\s*\{[^}]*repeat\(8, minmax\(0, 1fr\)\)/s);
  assert.match(css, /\.memory-card\s*\{[^}]*aspect-ratio:\s*1 \/ 1/s);
  assert.match(css, /\.card-front img\s*\{[^}]*object-fit:\s*contain/s);
  assert.doesNotMatch(css, /\.memory-grid\.(?:normal|large) \.memory-card\s*\{/);
  assert.match(cardBack, /\.card-back\{[^}]*card-back-violet-gold\.webp[^}]*background-size:cover/);
});

test('gibt direkt über den dokumentierten Transport auf und meldet den Versand sichtbar zurück', () => {
  const root = path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuddelmory', 'app');
  const game = fs.readFileSync(path.join(root, 'knuddelmory-game.js'), 'utf8');
  const transport = fs.readFileSync(path.join(root, 'knuddelmory-transport.js'), 'utf8');
  assert.doesNotMatch(game, /window\.confirm/);
  assert.match(game, /if \(!HogMemoryTransport\.resign\(\)\)/);
  assert.match(game, /el\('resign'\)\.disabled = true/);
  assert.match(game, /Partie wird aufgegeben/);
  assert.match(transport, /HogClientTransport\.scope\('hog:memory'\)/);
  assert.match(transport, /resign: function \(\) \{ return wire\.send\('resign'\); \}/);
});

test('bietet 64 Motive und mischt in allen drei Feldgrößen jedes Motiv genau zweimal', () => {
  const motifs = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'knuddelmory', 'domain', 'KnuddelmoryMotifs.js'), 'utf8');
  assert.match(motifs, /knuddelmoryMotifs/);
  assert.equal(create(() => .19).motifs.length, 64);
  ['small', 'normal', 'large'].forEach((size) => {
    const deck = create(() => .19).createDeck(size), counts = {};
    deck.forEach((motif) => { counts[motif] = (counts[motif] || 0) + 1; });
    assert.equal(deck.length, size === 'small' ? 16 : size === 'large' ? 48 : 32);
    Object.keys(counts).forEach((motif) => assert.equal(counts[motif], 2));
  });
});

test('ersetzt nur die freigegebene Schatztruhengrafik und behält die Motiv-ID beider Karten', () => {
  const root = path.resolve(__dirname, '../../../src/client/games/knuddelmory');
  const context = {}; context.window = context;
  vm.runInNewContext(fs.readFileSync(path.join(root, 'app/knuddelmory-motifs.js'), 'utf8'), context);
  const graphic = context.HogMemoryMotifs.source('plush-treasure-chest');
  assert.equal(graphic, 'assets/cards/scenes/variants/treasure-chest-v2.png');
  assert.ok(fs.existsSync(path.join(root, graphic)));
  assert.ok(fs.existsSync(path.join(root, 'assets/cards/scenes/plush-treasure-chest.webp')));
  assert.equal(context.HogMemoryMotifs.source('blue-billiard-shot'), 'assets/cards/scenes/blue-billiard-shot.webp');
});

test('bietet Klein, Normal und Groß als 8, 16 und 24 Paare an', () => {
  const lobby = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'knuddelmory', 'ui', 'HogKnuddelmoryLobby.js'), 'utf8');
  assert.match(lobby, /Klein 4 × 4 \(8 Paare\)/);
  assert.match(lobby, /Normal 8 × 4 \(16 Paare\)/);
  assert.match(lobby, /Groß 8 × 6 \(24 Paare\)/);
  assert.match(lobby, /\? 'small' : options\.fieldSize === 'Groß 8 × 6 \(24 Paare\)' \? 'large' : 'normal'/);
});

test('Pärchen bringt einen weiteren Zug, ein Fehlversuch wechselt nach der Auflösung', () => {
  const { match, game } = joined('small'), first = pair(game, game.cards[0].motif), other = game.cards.find((card) => card.motif !== game.cards[0].motif).index;
  match.flip(1, first[0]); const hit = match.flip(1, first[1]);
  assert.equal(hit.game.players[0].score, 1); assert.equal(game.turn, '1');
  match.flip(1, other); const miss = match.flip(1, game.cards.find((card) => card.state === 'back' && card.motif !== game.cards[other].motif).index);
  assert.equal(miss.resolving, true); assert.equal(game.phase, 'resolving');
  match.resolve(game); assert.equal(game.phase, 'active'); assert.equal(game.turn, '2');
});

test('weist ungültige Kartenaktionen zuverlässig ab', () => {
  const { match, game } = joined('small'), index = 0;
  assert.match(match.flip(2, index).error, /nicht am Zug/);
  match.flip(1, index); assert.match(match.flip(1, index).error, /kann gerade nicht/);
  match.flip(1, game.cards.find((card) => card.motif !== game.cards[index].motif).index);
  assert.match(match.flip(1, 3).error, /Keine aktive Partie/);
});

test('Snapshot verrät verdeckte Motive nicht und bleibt deutlich unter dem Payload-Limit', () => {
  const { match, game } = joined('normal'), snapshot = match.snapshot(game, 1);
  assert.ok(snapshot.cards.every((card) => card.state !== 'back' || card.motif === null));
  assert.ok(JSON.stringify(snapshot).length < 9000);
});

test('ermittelt Sieg, Unentschieden bei Klein und Aufgabe nach zwei Abläufen', () => {
  const { match, game } = joined('small');
  game.cards.forEach((card) => { card.state = 'won'; }); game.players[0].score = 5; game.players[1].score = 3;
  game.cards[0].state = 'back'; game.cards[1].state = 'back'; game.cards[1].motif = game.cards[0].motif;
  match.flip(1, 0); const won = match.flip(1, 1); assert.equal(won.finished, true); assert.equal(game.winner, '1');
  const draw = joined('small'); draw.game.cards.forEach((card) => { card.state = 'won'; }); draw.game.players[0].score = 3; draw.game.players[1].score = 4; draw.game.cards[0].state = 'back'; draw.game.cards[1].state = 'back'; draw.game.cards[1].motif = draw.game.cards[0].motif; draw.match.flip(1, 0); draw.match.flip(1, 1); assert.equal(draw.game.finishedDraw, true);
  const time = joined('small'); time.match.timeout(time.game); time.game.turn = '1'; const forfeited = time.match.timeout(time.game); assert.equal(forfeited.finished, true); assert.equal(time.game.winner, '2');
  const surrender = joined('small'); const resigned = surrender.match.resign(1); assert.equal(resigned.finished, true); assert.equal(surrender.game.winner, '2');
});

test('dreht offene Karten bei Aufgabe und endgültigem Zeitablauf zurück', () => {
  const surrender = joined('small');
  surrender.match.flip(1, 0);
  const resigned = surrender.match.resign(1);
  assert.equal(resigned.finished, true);
  assert.deepEqual(Array.from(resigned.game.open), []);
  assert.equal(resigned.game.cards[0].state, 'back');

  const resolving = joined('small'), first = pair(resolving.game, resolving.game.cards[0].motif)[0], second = resolving.game.cards.find((card) => card.motif !== resolving.game.cards[first].motif).index;
  resolving.match.flip(1, first);
  resolving.match.flip(1, second);
  const leftDuringReveal = resolving.match.resign(1);
  assert.equal(leftDuringReveal.finished, true);
  assert.deepEqual(Array.from(leftDuringReveal.game.open), []);
  assert.equal(leftDuringReveal.game.cards[first].state, 'back');
  assert.equal(leftDuringReveal.game.cards[second].state, 'back');

  const timeout = joined('small');
  timeout.match.flip(1, 0);
  timeout.game.turn = '1';
  timeout.game.timeoutStreak = '1';
  timeout.game.cards[1].state = 'open';
  timeout.game.open.push(1);
  const forfeited = timeout.match.timeout(timeout.game);
  assert.equal(forfeited.finished, true);
  assert.deepEqual(Array.from(forfeited.game.open), []);
  assert.equal(forfeited.game.cards[1].state, 'back');
});

test('blendet den Zugtimer nach dem Partieende dauerhaft aus', () => {
  const game = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuddelmory', 'app', 'knuddelmory-game.js'), 'utf8');
  assert.match(game, /state && state\.phase !== 'finished' && state\.turnDeadline/);
  assert.match(game, /el\('clock'\)\.hidden = finished \|\| !next\.turnDeadline/);
});

test('zeigt Spielausgänge ausschließlich in der integrierten Tischfläche', () => {
  const root = path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuddelmory');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const game = fs.readFileSync(path.join(root, 'app', 'knuddelmory-game.js'), 'utf8');
  assert.match(html, /class="memory-result" id="result" role="status" aria-live="polite" hidden/);
  assert.match(game, /result\.hidden = !finished/);
  assert.doesNotMatch(game, /HogVictory\.playForWinner|HogVictory\.playForSoloCompletion/);
});
