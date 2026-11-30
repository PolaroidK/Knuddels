const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
function fixture() {
  const context = { window: {} }, frames = [], renders = [], errors = [];
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../src/client/app/hog-event-playback.js'), 'utf8'), context);
  const playback = context.window.HogEventPlayback.create({ render(state, locked) { renders.push({ sequence: state.eventSeq, locked }); }, apply(state, event) { state.eventSeq = event.seq; }, animate(state, event, done) { frames.push({ event, done }); }, accepts: state => state.phase !== 'finished', error: text => errors.push(text) });
  const state = (sequence, floor = 1) => ({ id: 'match-1', phase: 'roll', eventSeq: sequence, events: Array.from({ length: Math.max(0, sequence - floor + 1) }, (_, i) => ({ seq: floor + i })) });
  playback.receive(state(0)); return { playback, frames, renders, errors, state };
}
test('eine ausstehende Anfrage wird gesperrt und eine Ablehnung erlaubt genau den nächsten Versuch', () => {
  const f = fixture(); let sends = 0; assert.equal(f.playback.request(() => { sends++; }), true);
  assert.equal(f.playback.request(() => { sends++; }), false); f.playback.error({ message: 'Abgelehnt' });
  assert.equal(f.playback.request(() => { sends++; }), true); assert.equal(sends, 2); assert.deepEqual(f.errors, ['Abgelehnt']);
});
test('ein fehlgeschlagener Versand wird gemeldet und gibt die Eingabe wieder frei', () => {
  const f = fixture(); assert.equal(f.playback.request(() => false), false); assert.equal(f.playback.locked(), false); assert.equal(f.errors.length, 1);
});
test('gleiche Wiederaufnahme unterbricht keine Animation; neue Ereignisse folgen geordnet genau einmal', () => {
  const f = fixture(); f.playback.receive(f.state(2)); const first = f.frames.shift();
  f.playback.receive({ ...f.state(2), restore: true }); assert.equal(f.frames.length, 0);
  f.playback.receive(f.state(3)); first.done(); assert.equal(f.frames.shift().event.seq, 2);
  // Ein separater Lauf prüft die gesamte Folge einschließlich doppelter Zustandsmeldungen.
  const g = fixture(); g.playback.receive(g.state(3)); g.playback.receive(g.state(3)); const played = [];
  while (g.frames.length) { const frame = g.frames.shift(); played.push(frame.event.seq); frame.done(); }
  assert.deepEqual(played, [1, 2, 3]); assert.equal(g.playback.locked(), false);
});
test('bei einer Journallücke endet zuerst die laufende Bewegung, dann gilt der neueste volle Stand', () => {
  const f = fixture(); f.playback.receive(f.state(2)); const first = f.frames.shift();
  f.playback.receive(f.state(20, 15)); f.playback.receive(f.state(23, 18)); assert.equal(f.playback.locked(), true);
  first.done(); assert.equal(f.frames.length, 0); assert.equal(f.renders.at(-1).sequence, 23); assert.equal(f.playback.locked(), false);
  assert.equal(f.playback.receive(f.state(4)), false); assert.equal(f.renders.at(-1).sequence, 23);
});
