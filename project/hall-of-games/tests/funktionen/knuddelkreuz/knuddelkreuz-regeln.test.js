// Spieleigene Knuddelkreuz-Regeln: weiße und farbige Kreuze, Schlusszahl, Spielende und Ranking.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, colourPhase } = require('../../hilfen/spiele/knuddelkreuz.fixture');
const { plain } = require('../../hilfen/backend');

test('der weiße Wurf kreuzt nur vorwärts offene Felder; danach setzt die aktive Person Farbe und gibt den Wurf weiter', () => {
  let state = start(2, { dice: [2, 3, 1, 1, 1, 1] });
  state.match.roll(1); state.match.white(1, 'red'); state.match.passWhite(2);
  assert.deepEqual(plain(state.game.players[0].sheet.rows.red), [5]);
  assert.match(state.match.white(1, 'yellow').error, /nicht offen/);
  state = start(2, { dice: [1, 2, 4, 1, 1, 1] });
  state.match.roll(1); state.match.passWhite(1); state.match.passWhite(2);
  const result = state.match.colour(1, 'red', 0);
  assert.deepEqual(plain(state.game.players[0].sheet.rows.red), [5]);
  assert.deepEqual([state.game.phase, state.game.turn], ['roll', '2']); assert.match(result.notice, /Bea würfelt/);
});

test('die weiße Entscheidung ist persönlich, unabhängig vom aktiven Würfler', () => {
  const state = start(2, { dice: [1, 1, 1, 1, 1, 1] });
  state.match.roll(1);
  assert.equal(state.snapshot(state.game, '2').canRespondWhite, true);
  state.match.passWhite(2);
  assert.equal(state.snapshot(state.game, '2').canRespondWhite, false);
  assert.equal(state.snapshot(state.game, '1').canRespondWhite, true);
});

test('die Schlusszahl ist erst nach fünf Kreuzen erlaubt, schließt die Reihe und zählt den Bonus', () => {
  const { match, game } = start(), player = game.players[0];
  player.sheet.rows.red = [2, 3, 4, 5]; game.lockedRows = {};
  colourPhase(game, [5, 1], { red: 7, yellow: 1, green: 1, blue: 1 });
  assert.match(match.colour(1, 'red', 0).error, /nicht kreuzen/); assert.equal(game.lockedRows.red, undefined);
  player.sheet.rows.red.push(6);
  match.colour(1, 'red', 0);
  assert.equal(game.lockedRows.red, '1'); assert.deepEqual(plain(player.sheet.rows.red), [2, 3, 4, 5, 6, 12]); assert.equal(player.sheet.closedRows.red, true);
});

test('die Partie endet mit der zweiten geschlossenen Reihe oder dem vierten Fehlwurf', () => {
  const closed = start(), player = closed.game.players[0];
  player.sheet.rows.red = [2, 3, 4, 5, 6]; closed.game.lockedRows = { yellow: '2' }; closed.game.phase = 'white';
  closed.game.dice = { white: [6, 6], colours: { red: 1, yellow: 1, green: 1, blue: 1 } };
  assert.equal(closed.match.white(1, 'red').finished, true); assert.equal(closed.game.phase, 'finished');
  const missed = start(); missed.game.players[0].sheet.misses = 2; missed.game.players[0].sheet.rows.red = [2];
  colourPhase(missed.game); missed.match.passColour(1);
  assert.equal(missed.game.players[0].sheet.misses, 3, 'Ein bewusster Farbpass ist ein Fehlwurf.');
  colourPhase(missed.game);
  assert.equal(missed.match.passColour(1).finished, true); assert.equal(missed.game.ranking.length, 2);
});

test('das Ranking vergibt Gleichständen denselben Platz und führt Aufgebende zuletzt', () => {
  const { match, game } = start(3);
  match.resign(3); game.players[1].sheet.misses = 1; game.lockedRows = { red: '1', yellow: '2' };
  colourPhase(game); match.passColour(1);
  assert.deepEqual(game.ranking.map(entry => [entry.nick, entry.place, entry.resigned]), [['Alex', 1, false], ['Bea', 1, false], ['Chris', 3, true]]);
});
