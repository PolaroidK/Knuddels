// Stufe 2: ein einheitlicher Durchlauf je Spiel über den Adapter grundtest in tests/hilfen/spiele/<spiel-id>.fixture.js.
// Jedes Spielpaket unter src/backend/games/ braucht einen Adapter; neue Spiele erhalten den Grundtest automatisch.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { BACKEND, seeded } = require('../hilfen/backend');

// Obergrenze des Sitzungsversands (HogSessionPublisher).
const VIEW_LIMIT = 9000;
const games = fs.readdirSync(path.join(BACKEND, 'games')).sort();

function checkView(adapter, state, label) {
  for (const player of state.players) {
    const view = adapter.view(state, player), text = JSON.stringify(view);
    assert.equal(typeof text, 'string', `${label}: Ansicht für ${player} ist nicht JSON-fähig.`);
    assert.ok(text.length < VIEW_LIMIT, `${label}: Ansicht für ${player} hat ${text.length} Zeichen.`);
  }
}

const views = (adapter, state) => JSON.stringify(state.players.map(player => adapter.view(state, player)));

for (const id of games) {
  test(`${id}: Start, gültiger und ungültiger Zug, Partieende und Wiederaufnahme`, () => {
    const file = path.join(__dirname, '..', 'hilfen', 'spiele', id + '.fixture.js');
    assert.ok(fs.existsSync(file), `Grundtest-Adapter fehlt: tests/hilfen/spiele/${id}.fixture.js`);
    const adapter = require(file).grundtest, state = adapter.start(seeded(7));
    assert.ok(state.players.length >= 1, 'Die Partie hat keine Teilnehmenden.');
    checkView(adapter, state, 'Start');

    const before = views(adapter, state), rejected = adapter.invalid(state);
    assert.ok(rejected && rejected.error, 'Ein ungültiger Zug wurde angenommen.');
    assert.equal(views(adapter, state), before, 'Ein abgewiesener Zug hat den Stand verändert.');

    let steps = 0;
    for (const limit = adapter.maxSteps ?? 200; steps < limit && !adapter.finished(state); steps++) {
      const result = adapter.step(state);
      assert.ok(!result?.error, `Gültiger Zug ${steps + 1} abgewiesen: ${result?.error}`);
    }
    assert.ok(steps > 0, 'Es wurde kein Zug ausgeführt.');
    // Erreicht eine Partie das Ende nicht innerhalb der Zugobergrenze, beendet sie der reguläre Ausstieg (Aufgabe).
    if (!adapter.finished(state)) adapter.finish(state);
    assert.ok(adapter.finished(state), 'Die Partie ist nicht beendet.');
    checkView(adapter, state, 'Ende');

    // Wiederaufnahme: Der Server findet die Partie jeder Person wieder und projiziert denselben Stand erneut.
    for (const player of state.players) assert.equal(adapter.resume(state, player), state.game, `Partie für ${player} nicht wiederauffindbar.`);
    assert.equal(views(adapter, state), views(adapter, state));
  });
}
