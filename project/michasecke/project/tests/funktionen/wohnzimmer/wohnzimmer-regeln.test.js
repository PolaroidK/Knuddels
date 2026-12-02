// Stufe 3: Eigenes des Wohnzimmers – Tageszeit, MichasCat-Zustand, Polaroid-Momente und ihre Speicherung je Tag.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadAppModule } = require('../../hilfen/app-modul');

test('Tageszeit, MichasCat-Zustand und Polaroid-Momente folgen den Wohnzimmerregeln', () => {
  const App = {};
  for (const file of ['room-time-phase.js', 'room-state-transition.js', 'polaroid-moment-eligibility.js']) loadAppModule('domain/' + file, App);
  for (const [hour, phase] of [[7, 'morning'], [12, 'day'], [20, 'evening'], [1, 'night']]) assert.equal(App._roomTimePhase(hour), phase, `${hour} Uhr`);
  const start = 1000000, day = '2026-07-22';
  let state = {};
  ['A', 'B', 'C'].forEach((nick, index) => { state = App._transitionRoomState({ state, actionId: 'snack', userId: nick, nick, now: start + index, day }); });
  assert.equal(state.catMood, 'mischievous');
  assert.equal(state.eventId, 'snackChaos');
  assert.ok(App._eligiblePolaroidMoments({ state, actionId: 'snack', nick: 'C', now: start + 2, hour: 20 }).some(item => item.type === 'snackChaos'));
  state = App._transitionRoomState({ state, actionId: 'coffee', userId: 'D', nick: 'D', now: start + 3, day });
  assert.ok(App._eligiblePolaroidMoments({ state, actionId: 'coffee', nick: 'D', now: start + 3, hour: 1 }).some(item => item.type === 'midnightCoffee'));
});

test('ein Polaroid-Moment wird am selben Tag nur einmal gespeichert', () => {
  let room = {}, moments = [], sequence = 0;
  const App = loadAppModule('application/services/living-room-evolution-service.js', {
    _loadRoomState: () => room, _saveRoomState: value => { room = value; return true; },
    _transitionRoomState: options => Object.assign({}, options.state, { changed: options.actionId }),
    _eligiblePolaroidMoments: () => [{ type: 'snackChaos', nicks: ['A', 'B', 'C'] }],
    _loadPolaroidMoments: () => moments, _savePolaroidMoments: value => { moments = value; return true; },
    _newId: () => `moment-${++sequence}`,
  });
  assert.equal(App._evolveLivingRoom({ actionId: 'snack', day: '2026-07-22', now: 10 }).unlocked.length, 1);
  assert.equal(App._evolveLivingRoom({ actionId: 'snack', day: '2026-07-22', now: 11 }).unlocked.length, 0);
  assert.equal(moments.length, 1);
});
