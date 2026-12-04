// Stufe 1: Schutz vor Datenverlust beim Speichern (Persistenzgrenze, Besucherverzeichnis, Gästebuch, Einstellungen).
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadAppModule } = require('../hilfen/app-modul');

const copy = value => JSON.parse(JSON.stringify(value));

test('App-Speicher lehnt Werte über der Persistenzgrenze ab, statt sie abzuschneiden', () => {
  const stored = {};
  const App = loadAppModule('infrastructure/persistence-payload-policy.js');
  loadAppModule('repositories/app-object-repository.js', App, { KnuddelsServer: { getPersistence: () => ({
    getObject: (key, fallback) => key in stored ? stored[key] : fallback, setObject: (key, value) => { stored[key] = value; } }) } });
  for (const [value, allowed] of [[{ text: 'x'.repeat(49900) }, true], [{ text: 'x'.repeat(50000) }, false], [{ text: '界'.repeat(40000) }, false]]) {
    assert.equal(App._isPersistencePayloadWithinLimit(value), allowed, `${value.text.length} Zeichen`);
  }
  assert.equal(App._setAppObject('ok', { value: 1 }), true);
  assert.equal(App._setAppObject('zu-gross', { text: 'x'.repeat(50000) }), false);
  assert.deepEqual(Object.keys(stored), ['ok']);
});

test('Besucherverzeichnis: fehlgeschlagene Migration oder Segmentschreibung erhält den letzten Stand; Diagnose bleibt im Log', () => {
  const stored = { visitors: {} };
  for (let i = 0; i < 400; i++) stored.visitors[i] = { nick: 'Gast'.repeat(12) + i, visitCount: 1, lastVisit: i, highlight: 'Stammgast'.repeat(8) };
  const legacy = copy(stored.visitors);
  let fail = '';
  // Neustart: neuer App-Zustand auf demselben Speicher.
  const restart = () => {
    const app = { persistenceKeys: { visitors: 'visitors' }, _getAppObject: (key, fallback) => copy(stored[key] || fallback),
      _setAppObject: (key, value) => {
        if (key === fail || JSON.stringify(value).length > 50000) return false;
        stored[key] = copy(value); return true;
      } };
    for (const file of ['infrastructure/persistence-payload-policy.js', 'repositories/visitor-directory-repository.js', 'application/services/visitor-count-query.js']) loadAppModule(file, app);
    return app;
  };
  let app = restart();
  const next = app._loadVisitorDirectory(); next.newPerson = { nick: 'Neu', visitCount: 1 };
  fail = 'visitors.segments';
  assert.throws(() => app._saveVisitorDirectory(next), /visitor-directory.*commit/);
  assert.deepEqual(copy(restart()._loadVisitorDirectory()), legacy, 'Fehlgeschlagene Migration liest unverändert das Altschema.');
  fail = '';
  assert.equal(app._saveVisitorDirectory(next), true, 'Großer Bestand muss speicherbar bleiben.');
  app = restart();
  assert.equal(app._getVisitorCount(), 401);
  assert.deepEqual(copy(app._loadVisitorDirectory()), next);
  assert.deepEqual(stored.visitors, legacy, 'Altdaten bleiben bis zur vollständigen Migration erhalten.');

  const before = copy(restart()._loadVisitorDirectory());
  next.other = { nick: 'Weiterer Gast' };
  fail = 'visitors.segments';
  assert.throws(() => app._saveVisitorDirectory(next), /visitor-directory.*commit/);
  assert.deepEqual(copy(restart()._loadVisitorDirectory()), before);
  fail = '';
  assert.equal(app._saveVisitorDirectory(next), true);
  fail = 'visitors.segment.' + (stored['visitors.segments'].generation === 0 ? 1 : 0) + '.0';
  assert.throws(() => app._saveVisitorDirectory(next), /visitor-directory/);
  assert.equal(restart()._getVisitorCount(), 402);
  fail = '';
  const safe = copy(restart()._loadVisitorDirectory());
  app._setAppObject = () => { throw new Error('storage unavailable'); };
  assert.throws(() => app._saveVisitorDirectory(next), /storage unavailable/);
  assert.deepEqual(copy(restart()._loadVisitorDirectory()), safe);

  const diagnostics = [], notices = [];
  loadAppModule('controllers/user-joined-controller.js', app);
  Object.assign(app, { _isHumanUser: () => true, _requireAllowedChannel: () => true,
    _registerUserJoin: () => { throw new Error('visitor-directory: segment write failed'); },
    _logApplicationError: text => diagnostics.push(text), _sendPrivateText: (user, text) => notices.push(text) });
  assert.equal(app.onUserJoined({}), false);
  assert.match(diagnostics[0], /visitor-directory: segment write failed/);
  assert.ok(!notices[0].includes('segment'), 'Technische Diagnose bleibt im Log und erreicht keine Nutzer.');
});

test('Gästebuch und Einstellungen: Speicherfehler lassen den wirksamen Stand unverändert und nennen keine Speicherdetails', () => {
  for (const action of ['create', 'delete']) for (const outcome of [false, 'throw']) {
    const entries = [{ id: '1', userId: '1', text: 'Vorhanden' }];
    const app = { settings: { features: { guestbook: true } }, persistenceKeys: {}, _cleanText: value => value || '',
      _getGuestbook: () => entries, _loadUserNumber: () => 0, _newId: () => '2', _userId: () => '1', _userNick: () => 'Test',
      _isMichaseckeAdmin: () => false, _isGuestbookDeleteAllowed: () => true,
      _saveGuestbook: () => { if (outcome === 'throw') throw new Error('private'); return false; },
      _saveUserNumber: () => assert.fail('Kein Cooldown nach Schreibfehler'), _getProfile: () => assert.fail('Keine Belohnung nach Schreibfehler') };
    loadAppModule(`application/use-cases/${action}-guestbook-entry.js`, app);
    const result = action === 'create' ? app._addGuestbookEntry({}, { text: 'Neuer Gruß' }) : app._deleteGuestbookEntry({}, { id: '1' });
    assert.equal(result.errorScope, 'guestbook', `${action}/${outcome}`);
    assert.deepEqual(entries, [{ id: '1', userId: '1', text: 'Vorhanden' }]);
  }
  for (const outcome of [true, false, 'throw']) {
    let saved = { greeting: 'Alt' };
    const app = { settings: saved, _cleanText: value => value || '', _getAllowedChannelNames: () => ['michasecke'], _isMichaseckeAdmin: () => true,
      _saveStoredSettings: value => { if (outcome === 'throw') throw new Error('private storage detail'); if (outcome) saved = value; return outcome; } };
    loadAppModule('application/use-cases/save-settings.js', app);
    const result = app._saveMichaseckeSettings({}, { greeting: 'Neu' });
    assert.equal(app.settings.greeting, outcome === true ? 'Neu' : 'Alt');
    assert.equal(saved.greeting, app.settings.greeting, 'Ein Neuladen entspricht dem wirksamen Zustand.');
    assert.equal(result.errorScope, outcome === true ? undefined : 'admin');
    assert.ok(!JSON.stringify(result).includes('private storage detail'));
  }
});
