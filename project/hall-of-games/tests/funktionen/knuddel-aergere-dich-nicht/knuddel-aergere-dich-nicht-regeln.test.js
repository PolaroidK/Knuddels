// Spieleigene Regeln von Knuddel ärgere dich nicht: Herauskommen, Startfeld, Schlagen, drei Würfe, exaktes Ziel und Platzierung.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('../../hilfen/spiele/knuddel-aergere-dich-nicht.fixture');

const fixed = () => 0;

test('nur eine 6 bringt eine Figur aus dem Haus, danach wird erneut gewürfelt', () => {
  const { match, game } = start({ random: fixed });
  match.roll(1, 6); assert.equal(game.phase, 'move'); assert.equal(game.legal.length, 4);
  match.move(1, game.legal[0]); assert.deepEqual([game.phase, game.turnIndex], ['roll', 0]);
});

test('das Startfeld muss geräumt werden und ein Schlag schickt die Figur aus ihrer Mulde nach Hause', () => {
  const { match, game, first, second } = start({ random: fixed });
  assert.deepEqual([first.seat, second.seat], [0, 2]);
  first.tokens[0].progress = 0; game.phase = 'roll'; match.roll(1, 2); assert.equal(game.legal.join(','), first.tokens[0].id);
  first.tokens[0].progress = 3; second.tokens[0].progress = 24; game.phase = 'roll'; game.rollsLeft = 1;
  match.roll(1, 1); assert.equal(game.legal.join(','), first.tokens[0].id);
  const moved = match.move(1, first.tokens[0].id);
  assert.equal(second.tokens[0].progress, -1);
  assert.equal(Array.from(moved.events, event => event.type).join(','), 'move,hit,turn');
  assert.equal(moved.events.find(event => event.type === 'hit').from, 24);
});

test('ohne Figur auf der Bahn gibt es drei Würfe, ins Ziel nur mit exakter Augenzahl', () => {
  const { match, game, first } = start({ random: fixed });
  assert.equal(game.rollsLeft, 3); match.roll(1, 1); assert.deepEqual([game.phase, game.rollsLeft], ['roll', 2]);
  [41, 42, 43, 38].forEach((progress, index) => { first.tokens[index].progress = progress; });
  game.phase = 'roll'; game.rollsLeft = 1; match.roll(1, 6); assert.equal(game.legal.length, 0);
});

test('„Bis zum letzten Platz“ vergibt Plätze und endet erst mit der letzten Person', () => {
  const { match, game, first, second } = start({ random: fixed, settings: { finishMode: 'Bis zum letzten Platz' } });
  for (const [entry, place] of [[first, 1], [second, 2]]) {
    entry.tokens.forEach((token, index) => { token.progress = index === 0 ? 42 : 43; });
    Object.assign(game, { phase: 'move', dice: 1, legal: [entry.tokens[0].id] });
    match.move(entry.id, entry.tokens[0].id); assert.equal(entry.place, place);
  }
  assert.deepEqual([game.phase, game.winner], ['finished', first.id]);
});

test('eine Aufgabe zu dritt oder viert bricht ohne erfundenen Sieger ab, außer ein Platz 1 steht fest', () => {
  for (const count of [3, 4]) {
    const { match, game, players } = start({ count });
    match.resign(players[count - 1]); assert.deepEqual([game.phase, game.winner], ['finished', null]);
    assert.equal(match.snapshot(game, players[0]).abandoned, true);
  }
  const { match, game, players } = start({ count: 4, settings: { finishMode: 'Bis zum letzten Platz' } });
  game.players[1].place = 1; game.players[1].tokens.forEach((token, index) => { token.progress = 40 + index; });
  match.resign(players[3]); assert.equal(game.winner, players[1]);
});
