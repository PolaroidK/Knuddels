// Stufe 1: gemeinsame Ansichtssitzungen, Sitzungsversand und Zustandswiederaufnahme (HogViewSessions, HogSessionPublisher, HogStateSync).
const test = require('node:test');
const assert = require('node:assert/strict');
const { createClock } = require('../../../../tools/testing/clock.cjs');
const { loadBackend, plain } = require('../hilfen/backend');

function setup() {
  const active = {}, opened = [], clock = createClock();
  let failure = '';
  const user = {
    getUserId: () => 1, getNick: () => 'Prüfung', getClientType: () => 'Browser', sendPrivateMessage() {},
    canShowAppViewMode: () => true, canSendAppContent: () => failure !== 'denied',
    getAppContentSession: mode => active[mode] || null,
    sendAppContent(content) {
      if (failure === 'throw') throw new Error('Öffnen fehlgeschlagen');
      if (failure === 'null') return null;
      const old = active[content.mode];
      const session = { getUser: () => user, getAppViewMode: () => content.mode, getAppContent: () => content, events: [],
        sendEvent(type, data) { this.events.push({ type, data }); },
        remove() { if (active[content.mode] === session) delete active[content.mode]; content.closed(false); } };
      active[content.mode] = session; opened.push(session);
      if (old) old.getAppContent().closed(true);
      return session;
    },
  };
  function content(mode) {
    const listeners = [], loading = { enabled: true, setEnabled(value) { this.enabled = value; } };
    return { mode, getLoadConfiguration: () => loading, getAppViewMode: () => mode, setResponsive() {}, addCloseListener(fn) { listeners.push(fn); }, closed(replacing) { listeners.forEach(fn => fn(user, this, replacing)); } };
  }
  const globals = { AppViewMode: { Popup: 'Popup', Overlay: 'Overlay' }, ClientType: { Android: 'Android', IOS: 'IOS' }, Date: clock.Date,
    AppContent: { popupContent: () => content('Popup'), overlayContent: () => content('Overlay') } };
  const { HOG } = loadBackend(['core/HogViewSessions.js', 'core/HogStateSync.js', 'core/HogSessionPublisher.js', 'core/HogGameRegistry.js', 'core/HogPlayerMatchIndex.js'], { core: [], globals });
  Object.assign(HOG.core, { htmlFile: (file, data) => ({ file, data }), getChannelColours: () => ({}), assetRevisionFor: () => 'r-test' });
  const core = HOG.core, views = core.viewSessions;
  const open = (owner, matchId = '', extra = {}) => views.open(user, { owner, matchId, mode: 'Popup', create: () => content('Popup'), ...extra });
  return { core, views, user, active, opened, clock, open, fail: value => { failure = value; } };
}

test('übernimmt keine fremde Ansicht und erhält die bisherige bei abgelehntem, leerem oder werfendem Öffnen', () => {
  const value = setup(), foreign = { getAppViewMode: () => 'Popup', getUser: () => value.user, getAppContent: () => ({}) };
  value.active.Popup = foreign;
  assert.equal(value.open('game:knuno', 'match-1'), null); assert.equal(value.active.Popup, foreign);
  delete value.active.Popup;
  const first = value.open('game:knuno', 'match-1');
  assert.equal(value.open('game:knuno', 'match-1'), first, 'Gleiche Spiel- und Matchidentität wird wiederverwendet.');
  for (const failure of ['denied', 'null', 'throw']) {
    value.fail(failure); assert.equal(value.open('game:knuno', 'match-2'), null, failure);
    assert.equal(value.active.Popup, first); assert.equal(value.views.owns(value.user, 'game:knuno', first, 'match-1'), true);
  }
});

test('ein verspätetes Close der alten Ansicht verlässt weder die neue Partie noch löscht es deren Zustand', () => {
  const { core, views, user, active, open } = setup(); let left = 0;
  views.registerGame('knuno', 'hog:knuno:state');
  const registry = core.createGameRegistry(); registry.register({ id: 'knuno', eventPrefixes: ['hog:knuno:'], onEventReceived() {}, onUserLeft() { left++; } });
  const first = open('game:knuno', 'match-1'), next = open('game:knuno', 'match-2');
  core.stateSync.remember(1, 'hog:knuno:state', { id: 'match-2', phase: 'active' }, {});
  assert.equal(registry.closeGame(user, 'knuno', first), false); first.getAppContent().closed(true);
  assert.equal(left, 0); assert.equal(active.Popup, next);
  assert.equal(core.stateSync.recover(user, { type: 'hog:knuno:state' }, first), false);
  assert.equal(core.stateSync.recover(user, { type: 'hog:knuno:state' }, next), true);
  assert.equal(next.events.at(-1).data.id, 'match-2');
});

test('Zustand und persönliche Ereignisse erreichen nur das zugeordnete Spiel, Match und die eigene Person', () => {
  const { core, views, user, open } = setup();
  views.registerGame('knuno', 'hog:knuno:state'); const session = open('game:knuno', 'match-2'), maps = { 1: session };
  assert.equal(core.publishSessionState([{ id: 1 }], [maps], 'hog:knuno:state', () => ({ id: 'match-1', phase: 'active' })), 1);
  assert.equal(session.events.length, 0);
  assert.equal(core.publishSessionState([{ id: 1 }, { id: 'computer', computer: true }], [maps], 'hog:knuno:state', () => ({ id: 'match-2', phase: 'active' })), 0);
  assert.equal(session.events.at(-1).data.id, 'match-2');
  const other = { ...user, getUserId: () => 2 };
  assert.equal(views.notify(user, 'hog:sound:settings', { enabled: false }), 1);
  assert.equal(views.notify(other, 'hog:sound:settings', { enabled: false }), 0);
  assert.equal(views.notify(user, 'hog:sound:settings', { text: 'x'.repeat(9501) }), 0);
});

test('übergroße Projektionen sind Versandfehler ohne Sitzungsverlust; undefinierte Felder fallen weg', () => {
  const { core } = setup(), received = [], session = { sendEvent: (type, data) => received.push(data) }, sessions = { 1: session };
  assert.equal(core.publishSessionState([{ id: '1' }], [sessions], 'hog:test:state', () => ({ text: 'x'.repeat(9000) })), 1);
  assert.equal(sessions[1], session); assert.equal(received.length, 0);
  assert.equal(core.sendSessionEvent(session, 'test', { card: 'H-J', suit: undefined }), true);
  assert.deepEqual(plain(received[0]), { card: 'H-J' });
});

test('die Wiederaufnahme liefert nur den eigenen Stand, bindet die neue Sitzung an und weist fremde oder abgelaufene Abfragen ab', () => {
  const { core, user, clock } = setup(), received = [], session = { sendEvent: (type, data) => received.push({ type, data }) };
  const maps = [{ 1: { sendEvent() { throw new Error('Unterbrochen'); } }, 2: { sendEvent() {} } }];
  assert.equal(core.publishSessionState([{ id: '1' }, { id: '2' }], maps, 'hog:test:state', () => ({ phase: 'active', turn: 1 })), 1);
  assert.equal(maps[0][1], undefined);
  core.stateSync.recover(user, { type: 'hog:test:state' }, session);
  assert.equal(maps[0][1], session); assert.equal(received.at(-1).data.turn, 1);
  const revision = received.at(-1).data._hogSync.revision;
  core.stateSync.recover(user, { type: 'hog:test:state', revision }, session);
  assert.equal(received.length, 1, 'Bereits bestätigte Revisionen werden übersprungen.');
  for (const type of ['hog:test:move', 'hog:other:state', '*']) assert.equal(core.stateSync.recover(user, { type }, session), false, type);
  assert.equal(core.stateSync.recover({ getUserId: () => 3 }, { type: 'hog:test:state' }, session), false);
  clock.advance(1800001);
  assert.equal(core.stateSync.recover(user, { type: 'hog:test:state' }, session), false);
});

test('der Partieindex zählt Partien unabhängig vom ausgeschiedenen Gastgeber und schützt neue Zuordnungen', () => {
  const { core } = setup();
  const old = { id: 'old', phase: 'active', players: [{ id: '1', resigned: true }, { id: '2' }] }, index = { 1: old, 2: old };
  const ownership = core.createPlayerMatchIndex(index, 'resigned');
  assert.equal(ownership.count(), 1); assert.equal(ownership.release(2), false); assert.equal(ownership.release(1), true);
  const fresh = { id: 'new', phase: 'active', players: [{ id: '1' }, { id: '3' }] }; index[1] = fresh; index[3] = fresh;
  assert.equal(ownership.count(), 2); ownership.remove(old);
  assert.equal(ownership.get(1), fresh); assert.equal(ownership.get(2), null); assert.equal(ownership.count(), 1);
});

test('ein persönliches Ereignis erreicht keine parallel geöffnete Ansicht einer anderen Person', () => {
  const { views, user, open } = setup(), own = open('game:dame', 'own'), current = {};
  const other = { ...user, getUserId: () => 2, getAppContentSession: mode => current[mode] || null,
    sendAppContent(content) { const session = { events: [], getUser: () => other, getAppContent: () => content, getAppViewMode: () => content.mode, sendEvent(type, data) { this.events.push({ type, data }); } }; current[content.mode] = session; return session; } };
  const foreign = views.open(other, { owner: 'game:dame', matchId: 'foreign', mode: 'Popup', create: () => ({ mode: 'Popup', getLoadConfiguration: () => ({ setEnabled() {} }), getAppViewMode: () => 'Popup', setResponsive() {}, addCloseListener() {} }) });
  assert.ok(foreign);
  assert.equal(views.notify(user, 'hog:sound:settings', { enabled: false }), 1);
  assert.equal(own.events.length, 1);
  assert.equal(foreign.events.length, 0);
});
