const test = require('node:test');
const assert = require('node:assert/strict');
const { parsePage } = require('../support/client-dom');
const { attach } = require('../support/defeat-sound');
function setup() {
  const context = { document: parsePage('<body data-game-id="test"></body>') };
  const played = attach(context, 'test');
  return { context, played, audio: context.HogDefeat };
}
const state = extra => ({ id: 'partie-1', phase: 'finished', winner: 'opponent', ...extra });

test('persönliche Niederlage nutzt exakt die bestätigte Aufnahme und erklingt einmal', () => {
  const f = setup(); f.audio.forWinner(state()); f.audio.forWinner(state());
  assert.equal(f.played.length, 1); assert.match(f.played[0], /\/assets\/audio\/hog-defeat\.wav$/);
});
test('Sieg, Remis, aktive Partie, Abbruch, persönliche Aufgabe und Wiederherstellung bleiben still', () => {
  for (const extra of [{ winner: 'you' }, { winner: 'draw' }, { winner: null }, { phase: 'active' }, { abandoned: true }, { resigned: true }, { restore: true }, { id: '' }]) {
    const f = setup(); f.audio.forWinner(state(extra)); assert.equal(f.played.length, 0, JSON.stringify(extra));
  }
});
test('Stummschaltung und verborgene Ansichten gelten auch für Niederlagen', () => {
  const f = setup(); f.context.HogSound.setEnabled(false); f.audio.forWinner(state());
  f.context.HogSound.setEnabled(true); f.context.document.hidden = true; f.audio.forWinner(state());
  assert.equal(f.played.length, 0);
});
test('Ranglisten werten persönliche Punkte statt Arrayreihenfolge oder fremder Aufgabe aus', () => {
  const f = setup(), ranking = [{ id: 'a', total: 10 }, { id: 'b', total: 20 }, { id: 'c', total: 100, resigned: true }];
  f.audio.forLeader(state({ player: { id: 'a' }, ranking })); assert.equal(f.played.length, 1);
});
test('geteilte Spitze, fehlende eigene Wertung, ungültige Werte und ausgestiegene Personen bleiben still', () => {
  for (const extra of [
    { ranking: [{ id: 'a', total: 20 }, { id: 'b', total: 20 }] },
    { ranking: [{ id: 'b', total: 20 }] },
    { ranking: [{ id: 'a', total: 10, resigned: true }, { id: 'b', total: 20 }] },
    { ranking: [{ id: 'a', total: NaN }, { id: 'b', total: 20 }] },
    { ranking: [{ id: 'a', total: 10 }, { id: 'b', total: 20 }], personalExit: true }
  ]) {
    const f = setup(); f.audio.forLeader(state({ player: { id: 'a' }, ...extra })); assert.equal(f.played.length, 0);
  }
});
test('Sonderregeln melden nur ausdrücklich bestätigte persönliche Niederlagen', () => {
  const f = setup(); f.audio.play(state(), undefined); f.audio.play(state(), false); f.audio.play(state({ restore: true }), true);
  assert.equal(f.played.length, 0); f.audio.play(state(), true); assert.equal(f.played.length, 1);
});
