const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..', 'src', 'client', 'games');
const diceGames = {
  'knuffeln': 'red', 'knuddelpoker': 'red', 'knuddelzehn': 'red',
  'knuddelkreuz': 'white,red,yellow,green,blue'
};
const playerColourDiceGames = {
  'knuffeln': { app: 'knuffeln-game.js', matcher: /HogPlayerDiceColours\.activate\(next\.turnColour\)/ },
  'knuddelpoker': { app: 'knuddelpoker-game.js', matcher: /HogPlayerDiceColours\.activate\(next\.turnColour\)/ },
  'knuddelzehn': { app: 'knuddelzehn-renderer.js', matcher: /HogPlayerDiceColours\.activate\(next\.turnColour\)/ },
  'knuddel-aergere-dich-nicht': { app: 'knuddel-aergere-dich-nicht-game.js', matcher: /colours:\s*actor\.colour/ },
  'knuddelgans': { app: 'knuddelgans-game.js', matcher: /colours:\s*actor\.colour/ },
  'knuddelleiter': { app: 'knuddelleiter-game.js', matcher: /colours:\s*actor\.colour/ },
  'knuddelrennen': { app: 'knuddelrennen-game.js', matcher: /colours:\s*actor\.colour/ }
};

test('jedes Spiel mit Spielerfarben würfelt in der eigenen Zugfarbe', () => {
  Object.entries(playerColourDiceGames).forEach(([game, check]) => {
    const index = fs.readFileSync(path.join(root, game, 'index.html'), 'utf8');
    const app = fs.readFileSync(path.join(root, game, 'app', check.app), 'utf8');
    assert.match(index, /data-hog-dice-set="player"/);
    assert.match(app, check.matcher);
  });
});

test('alle Würfelspiele mit Spielerfarbe koppeln die zentrale 3D-Wurfkette an die Zugfarbe', () => {
  Object.entries(diceGames).forEach(([game, colors]) => {
    const index = fs.readFileSync(path.join(root, game, 'index.html'), 'utf8');
    const app = fs.readFileSync(path.join(root, game, 'app', game + (game === 'knuddelkreuz' ? '-dice' : '-game') + '.js'), 'utf8');
    assert.match(index, new RegExp('data-hog-dice-colors="' + colors + '"'));
    assert.match(index, /hog-dice3d\.js/);
    assert.match(index, /hog-dice3d-scene\.js/);
    assert.match(index, /hog-dice3d-value-highlight\.js/);
    assert.match(index, /hog-dice-roll\.js/);
    assert.ok(index.indexOf('hog-dice-result-motion.js') < index.indexOf('hog-dice-roll.js'));
    assert.match(app, /HogDiceRoll\.play/);
    if (game !== 'knuddelkreuz') { assert.match(index, /data-hog-dice-set="player"/); assert.match(index, /hog-player-dice-colours\.js/); assert.match(game === 'knuddelzehn' ? fs.readFileSync(path.join(root, game, 'app', 'knuddelzehn-renderer.js'), 'utf8') : app, /HogPlayerDiceColours\.activate\(next\.turnColour\)/); }
  });
});

test('alle Brettspiele mit Würfelwurf verwenden die zentrale Arena mit der Zugfarbe', () => {
  ['knuddel-aergere-dich-nicht', 'knuddelgans', 'knuddelleiter', 'knuddelrennen'].forEach((game) => {
    const index = fs.readFileSync(path.join(root, game, 'index.html'), 'utf8');
    const app = fs.readFileSync(path.join(root, game, 'app', game + '-game.js'), 'utf8');
    assert.match(index, /data-hog-dice-set="player"/);
    assert.match(index, /hog-dice-arena-assets\.js/);
    assert.match(index, /hog-dice3d-math\.js/);
    assert.match(index, /hog-dice3d-assets\.js/);
    assert.match(index, /hog-dice3d-scene\.js/);
    assert.match(index, /hog-dice3d\.js/);
    assert.match(index, /hog-dice-arena-layout\.js/);
    assert.match(index, /hog-dice-arena-animation\.js/);
    assert.match(index, /hog-dice-arena\.js/);
    assert.doesNotMatch(index, /hog-board-dice-throw\.js/);
    assert.match(app, /HogDiceArena\.roll/);
    assert.match(app, playerColourDiceGames[game].matcher);
    if (game === 'knuddelrennen' || game === 'knuddel-aergere-dich-nicht' || game === 'knuddelleiter') {
      // Das Animationsjournal benennt die würfelnde Person unabhängig vom neuesten Zugstand.
      assert.match(app, /var actor = visual\.players\.filter\(function \(player\) \{ return player\.id === event\.player; \}\)\[0\]/);
    }
  });
});
