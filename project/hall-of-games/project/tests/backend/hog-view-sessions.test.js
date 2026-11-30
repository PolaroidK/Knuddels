const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../../src/backend');

function setup() {
  const active = {}, opened = [], messages = [];
  let fail = '', supported = true;
  const user = {
    getUserId: () => 1, getNick: () => 'Prüfung', getClientType: () => 'Browser',
    canShowAppViewMode: () => supported, canSendAppContent: () => fail !== 'denied',
    getAppContentSession: (mode) => active[mode] || null,
    sendPrivateMessage: (text) => messages.push(text),
    sendAppContent(content) {
      if (fail === 'throw') { throw new Error('Öffnen fehlgeschlagen'); }
      if (fail === 'null') { return null; }
      const old = active[content.mode];
      const session = { getUser: () => user, getAppViewMode: () => content.mode, getAppContent: () => content, events: [],
        sendEvent(type, data) { this.events.push({ type, data }); },
        remove() { if (active[content.mode] === session) { delete active[content.mode]; } content.closed(false); }
      };
      active[content.mode] = session; opened.push(session);
      if (old) { old.getAppContent().closed(true); }
      return session;
    }
  };
  function content(mode, file, width, height) {
    const listeners = [], loading = { enabled: true, setEnabled(value) { this.enabled = value; } };
    return { mode, file, width, height, getLoadConfiguration: () => loading, getAppViewMode: () => mode, setResponsive(value) { this.responsive = value; }, addCloseListener(fn) { listeners.push(fn); }, closed(replacing) { listeners.forEach((fn) => fn(user, this, replacing)); } };
  }
  const context = { HOG: { version: '1.0', core: { htmlFile: (file, data) => ({ file, data }), getChannelColours: () => ({}), assetRevisionFor: () => 'r-test' }, ui: {} }, AppViewMode: { Popup: 'Popup', Overlay: 'Overlay' }, ClientType: { Android: 'Android', IOS: 'IOS' },
    AppContent: { popupContent: (file, w, h) => content('Popup', file, w, h), overlayContent: (file, w, h) => content('Overlay', file, w, h) }, JSON, Date };
  const load = (file) => vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
  ['core/HogViewSessions.js', 'ui/HogGamePopup.js', 'core/HogStateSync.js', 'core/HogSessionPublisher.js', 'core/HogGameRegistry.js'].forEach(load);
  function open(owner, matchId = '', extra = {}) { return context.HOG.core.viewSessions.open(user, { owner, matchId, mode: 'Popup', create: () => content('Popup', { file: 'identischer.r-test.html' }, 700, 600), ...extra }); }
  return { context, load, user, active, opened, messages, open, views: context.HOG.core.viewSessions, fail(value) { fail = value; }, support(value) { supported = value; } };
}

test('schaltet den nativen Ladebildschirm für Popups und Overlays vor der Plattformprüfung und dem Versand ab', () => {
  for (const mode of ['Popup', 'Overlay']) {
    const value = setup(), send = value.user.sendAppContent;
    let checked = 0;
    value.user.canSendAppContent = (content) => { checked++; assert.equal(content.getLoadConfiguration().enabled, false); return true; };
    value.user.sendAppContent = (content) => { assert.equal(content.getLoadConfiguration().enabled, false); return send(content); };
    const create = () => mode === 'Popup' ? value.context.AppContent.popupContent({}, 700, 600) : value.context.AppContent.overlayContent({}, 620, 430);
    const first = value.open('loading-test', 'first', { mode, create });
    const next = value.open('loading-test', 'next', { mode, create });
    assert.ok(first); assert.ok(next); assert.notEqual(first, next); assert.equal(checked, 2);
  }
});

test('Halma-Popup wird beim Knuno-Start weder übernommen noch geschlossen', () => {
  const value = setup(); value.load('games/knuno/ui/HogKnunoOverlay.js');
  const halma = value.open('game:halma', 'halma-1'), overlay = value.context.HOG.ui.createKnunoOverlay();
  assert.equal(overlay.openGameForUser(value.user, { matchId: 'knuno-1' }), null);
  assert.equal(overlay.close(value.user), null);
  assert.equal(value.active.Popup, halma); assert.equal(value.opened.length, 1); assert.equal(value.messages.length, 1);
  assert.equal(value.views.canOpenGame(value.user, 'knuno'), false);
});

test('nur gleiche eigene Spiel-/Matchidentität wird wiederverwendet; Ergebnisansicht bleibt bis zur Auswahl erhalten', () => {
  const value = setup(), first = value.open('game:knuno', 'match-1');
  assert.equal(value.open('game:knuno', 'match-1'), first);
  const second = value.open('game:knuno', 'match-2');
  assert.notEqual(second, first); assert.equal(value.active.Popup, second);
  assert.equal(value.views.close(value.user, 'game:knuno', first), null);
  first.getAppContent().closed(true);
  assert.equal(value.views.owns(value.user, 'game:knuno', second, 'match-2'), true);
  assert.equal(value.views.owns(value.user, 'game:knuno', second, 'match-1'), false);
});

test('unbekanntes Popup wird selbst bei gleichem HTML-Pfad nicht als eigene Ansicht übernommen', () => {
  const value = setup(), foreign = { getAppViewMode: () => 'Popup', getUser: () => value.user, getAppContent: () => ({ getHTMLFile: () => ({ getAssetPath: () => 'games/knuno/index.r-test.html' }) }) };
  value.active.Popup = foreign;
  assert.equal(value.open('game:knuno', 'match-1'), null);
  assert.equal(value.active.Popup, foreign);
});

test('direkter Beitrittslink lässt bei fremdem Popup die Lobby und Partie unangetastet', () => {
  const value = setup(), registry = value.context.HOG.core.createGameRegistry(); let joined = 0;
  registry.register({ id: 'knuno', lobby: { joinFromLink() { joined += 1; return 'gestartet'; } } });
  const halma = value.open('game:halma', 'halma-1');
  assert.equal(registry.joinLobby(value.user, 'knuno', 'offen-1'), null);
  assert.equal(joined, 0); assert.equal(value.active.Popup, halma);
  halma.remove();
  assert.equal(registry.joinLobby(value.user, 'knuno', 'offen-1'), 'gestartet');
  assert.equal(joined, 1);
});

test('abgelehntes, fehlgeschlagenes und werfendes Öffnen lässt die bisherige Ansicht bestehen', () => {
  for (const failure of ['denied', 'null', 'throw']) {
    const value = setup(), first = value.open('game:knuno', 'match-1');
    value.fail(failure); assert.equal(value.open('game:knuno', 'match-2'), null);
    assert.equal(value.active.Popup, first); assert.equal(value.views.owns(value.user, 'game:knuno', first, 'match-1'), true);
  }
  const value = setup(); value.support(false); assert.equal(value.open('game:knuno', 'match-1'), null); assert.equal(value.opened.length, 0);
});

test('geschlossene Sitzungen werden neu geöffnet und eigene Lobby erst nach erfolgreichem Öffnen entfernt', () => {
  const value = setup(), lobby = value.open('lobby:knuno', '', { mode: 'Overlay', create: () => value.context.AppContent.overlayContent({}, 600, 400) });
  value.fail('null'); assert.equal(value.open('game:knuno', 'match-1', { previous: lobby, previousOwner: 'lobby:knuno' }), null);
  assert.equal(value.active.Overlay, lobby);
  value.fail(''); const first = value.open('game:knuno', 'match-1', { previous: lobby, previousOwner: 'lobby:knuno' });
  assert.equal(value.active.Overlay, undefined); first.remove();
  const second = value.open('game:knuno', 'match-1'); assert.notEqual(second, first);
  assert.equal(value.views.current(value.user, 'Popup').session, second);
});

test('verspätetes altes Close löst weder Verlassen der neuen Partie noch Löschen ihres Zustandscaches aus', () => {
  const value = setup(), core = value.context.HOG.core; let left = 0;
  value.views.registerGame('knuno', 'hog:knuno:state');
  const registry = core.createGameRegistry(); registry.register({ id: 'knuno', eventPrefixes: ['hog:knuno:'], onEventReceived() {}, onUserLeft() { left++; } });
  const first = value.open('game:knuno', 'match-1'), next = value.open('game:knuno', 'match-2');
  core.stateSync.remember(1, 'hog:knuno:state', { id: 'match-2', phase: 'active' }, {});
  assert.equal(registry.closeGame(value.user, 'knuno', first), false); first.getAppContent().closed(true);
  assert.equal(left, 0); assert.equal(value.active.Popup, next);
  assert.equal(core.stateSync.recover(value.user, { type: 'hog:knuno:state' }, first), false);
  assert.equal(core.stateSync.recover(value.user, { type: 'hog:knuno:state' }, next), true);
  assert.equal(next.events.at(-1).data.id, 'match-2');
});

test('Zustandszustellung und Wiederaufnahme erreichen ausschließlich das zugeordnete Spiel und Match', () => {
  const value = setup(), core = value.context.HOG.core;
  value.views.registerGame('knuno', 'hog:knuno:state'); const session = value.open('game:knuno', 'match-2'), maps = { 1: session };
  assert.equal(core.publishSessionState([{ id: 1 }], [maps], 'hog:knuno:state', () => ({ id: 'match-1', phase: 'active' })), 1);
  assert.equal(session.events.length, 0);
  assert.equal(core.stateSync.recover(value.user, { type: 'hog:knuno:state' }, session), false);
  assert.equal(core.publishSessionState([{ id: 1 }], [maps], 'hog:knuno:state', () => ({ id: 'match-2', phase: 'active' })), 0);
  assert.equal(core.stateSync.recover(value.user, { type: 'hog:knuno:state' }, session), true);
  assert.equal(session.events.at(-1).data.id, 'match-2');
  assert.equal(core.publishSessionState([{ id: 1 }, { id: 'computer', computer: true }], [maps], 'hog:knuno:state', () => ({ id: 'match-2', phase: 'active' })), 0);
});

test('ein ausdrücklich gewähltes Neuspiel darf die aktuelle eigene Ansicht an den neuen Matchstand binden', () => {
  const value = setup(), core = value.context.HOG.core; value.views.registerGame('reversi', 'hog:reversi:state');
  const session = value.open('game:reversi', 'match-1'), registry = core.createGameRegistry();
  registry.register({ id: 'reversi', eventPrefixes: ['hog:reversi:'], onEventReceived() { core.publishSessionState([{ id: 1 }], [{ 1: session }], 'hog:reversi:state', () => ({ id: 'match-2', phase: 'active' })); } });
  assert.equal(registry.onEventReceived(value.user, 'hog:reversi:replay', {}, session), true);
  assert.equal(session.events.at(-1).data.id, 'match-2'); assert.equal(value.views.owns(value.user, 'game:reversi', session, 'match-2'), true);
});

test('neue Wrapper derselben Sitzung benötigen dasselbe registrierte AppContent und Öffnungsdatum', () => {
  const value = setup(), session = value.open('game:knuno', 'match-1');
  session.getOpenTimestamp = () => new Date(1000);
  const wrapped = { ...session, getOpenTimestamp: () => new Date(1000) };
  value.active.Popup = wrapped;
  assert.equal(value.views.owns(value.user, 'game:knuno', wrapped, 'match-1'), true);
  value.active.Popup = { ...wrapped, getOpenTimestamp: () => new Date(1001) };
  assert.equal(value.views.owns(value.user, 'game:knuno', value.active.Popup, 'match-1'), false);
});

test('noch aktive eigene Vorgänger werden erst nach bestätigtem Öffnen der Nachfolgeansicht entfernt', () => {
  const value = setup(), first = value.open('menu', 'settings'); let second, removed = 0;
  value.user.sendAppContent = (content) => {
    second = { getUser: () => value.user, getAppViewMode: () => 'Popup', getAppContent: () => content, remove() { content.closed(false); } };
    return second;
  };
  value.user.getAppContentSessions = () => [first, second];
  first.remove = () => { removed += 1; value.active.Popup = second; first.getAppContent().closed(false); };
  assert.equal(value.open('panel:knuno', 'help', { replaceOwners: ['menu'] }), second);
  assert.equal(removed, 1); assert.equal(value.views.owns(value.user, 'panel:knuno', second, 'help'), true);
  first.getAppContent().closed(true);
  assert.equal(value.views.owns(value.user, 'panel:knuno', second, 'help'), true);
});

test('verwendet den dokumentierten AppContent-Modus auch bei Emulatorsitzungen ohne eigenen Moduszugriff', () => {
  const value = setup(); value.views.registerGame('knuno', 'hog:knuno:state');
  const session = value.open('game:knuno', 'match-1'); delete session.getAppViewMode;
  assert.equal(value.views.owns(value.user, 'game:knuno', session, 'match-1'), true);
  assert.equal(value.views.ownerForGame(value.user, 'knuno', session, 'hog:knuno:connect'), 'game:knuno');
  value.context.HOG.core.stateSync.remember(1, 'hog:knuno:state', { id: 'match-1', phase: 'active' }, {});
  assert.equal(value.context.HOG.core.stateSync.recover(value.user, { type: 'hog:knuno:state' }, session), true);
});

test('Varianten unter einem gemeinsamen Katalogeintrag routen nur ihre eigenen Spiel- und Close-Ereignisse', () => {
  const value = setup(); value.views.registerGame('nine-ball', 'hog:nineball:state', 'billiard', 'hog:close-nine-ball');
  value.views.registerGame('snooker', 'hog:snooker:state', 'billiard', 'hog:close-snooker');
  const session = value.open('game:nine-ball', 'match-1');
  assert.equal(value.views.canOpenGame(value.user, 'billiard'), true);
  assert.equal(value.views.ownerForGame(value.user, 'billiard', session, 'hog:nineball:connect'), 'game:nine-ball');
  assert.equal(value.views.ownerForGame(value.user, 'billiard', session, 'hog:close-nine-ball'), 'game:nine-ball');
  assert.equal(value.views.ownerForGame(value.user, 'billiard', session, 'hog:snooker:connect'), null);
  assert.equal(value.views.ownerForGame(value.user, 'billiard', session, 'hog:close-snooker'), null);
});

test('alle 27 migrierten Spielöffner verwenden denselben Besitz- und Matchvertrag', () => {
  const inventory = fs.readdirSync(path.join(root, 'games')).flatMap((id) => {
    const folder = path.join(root, 'games', id, 'ui');
    return fs.existsSync(folder) ? fs.readdirSync(folder).filter((file) => /Overlay\.js$/.test(file)).map((file) => 'games/' + id + '/ui/' + file) : [];
  });
  assert.equal(inventory.length, 27);
  for (const file of inventory) {
    const value = setup(); value.load(file);
    const name = Object.keys(value.context.HOG.ui).find((key) => key !== 'createGamePopup');
    const overlay = value.context.HOG.ui[name](), gameId = file.split('/')[1];
    const first = overlay.openGameForUser(value.user, { matchId: 'match-1', playerCount: 4 });
    assert.ok(first, file); assert.equal(first.getAppContent().responsive, true, file);
    assert.equal(overlay.openGameForUser(value.user, { matchId: 'match-1' }), first, file);
    assert.equal(value.views.owns(value.user, 'game:' + gameId, first, 'match-1'), true, file);
  }
});

test('verwendet in der Spielansicht dieselben Paketregeln wie in der Lobby', () => {
  const value = setup(); value.load('games/knuno/ui/HogKnunoGuide.js'); value.load('games/knuno/ui/HogKnunoOverlay.js');
  const guide = value.context.HOG.core.gameGuides.knuno;
  const session = value.context.HOG.ui.createKnunoOverlay().openGameForUser(value.user, { matchId: 'rules-1' });
  assert.equal(session.getAppContent().file.data.rules, guide);
  assert.ok(JSON.stringify(session.getAppContent().file.data).length < 9500);
});

test('persönliche Einstellungsereignisse erreichen aktive eigene Popups und Overlays, keine veraltete Ansicht', () => {
  const f = setup(), popup = f.open('game:dame', 'd1');
  const menu = f.views.open(f.user, { owner: 'menu', mode: 'Overlay', create: () => f.context.AppContent.overlayContent({}, 620, 430) });
  assert.equal(f.views.notify(f.user, 'hog:sound:settings', { enabled: false }), 2);
  assert.deepEqual(popup.events[0], { type: 'hog:sound:settings', data: { enabled: false } }); assert.equal(menu.events.length, 1);
  delete f.active.Popup; assert.equal(f.views.notify(f.user, 'hog:sound:settings', { enabled: true }), 1); assert.equal(popup.events.length, 1);
  assert.equal(f.views.notify(f.user, 'hog:sound:settings', { text: 'x'.repeat(9501) }), 0);
});

test('ein persönliches Tonereignis erreicht keine parallel geöffnete Ansicht anderer Personen', () => {
  const f = setup(), own = f.open('game:dame', 'own'), current = {};
  const other = { ...f.user, getUserId: () => 2, getAppContentSession: mode => current[mode] || null,
    sendAppContent(content) { const session = { events: [], getUser: () => other, getAppContent: () => content, getAppViewMode: () => content.mode, sendEvent(type, data) { this.events.push({ type, data }); } }; current[content.mode] = session; return session; } };
  const foreign = f.views.open(other, { owner: 'game:dame', matchId: 'foreign', mode: 'Popup', create: () => f.context.AppContent.popupContent({}, 700, 600) });
  assert.ok(foreign); assert.equal(f.views.notify(f.user, 'hog:sound:settings', { enabled: false }), 1); assert.equal(own.events.length, 1); assert.equal(foreign.events.length, 0);
});
