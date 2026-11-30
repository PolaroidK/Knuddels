'use strict';
const assert = require('assert');
const load = require('../support/load-app-module');
const copy = value => JSON.parse(JSON.stringify(value));
const stored = { visitors: {} };
for (let i = 0; i < 400; i++) stored.visitors[i] = { nick: 'Gast'.repeat(12) + i, visitCount: 1, lastVisit: i, highlight: 'Stammgast'.repeat(8) };
const legacy = copy(stored.visitors);
let fail = '', writes = [];
function restart() {
  const app = { persistenceKeys: { visitors: 'visitors' },
    _getAppObject: (key, fallback) => copy(stored[key] || fallback),
    _setAppObject: (key, value) => {
      writes.push(key);
      if (key === fail) return false;
      if (JSON.stringify(value).length > 50000) return false;
      stored[key] = copy(value); return true;
    } };
  load('server/infrastructure/persistence-payload-policy.js', app);
  load('server/repositories/visitor-directory-repository.js', app);
  load('server/services/visitor-count-query.js', app);
  return app;
}
let app = restart();
const next = app._loadVisitorDirectory(); next.newPerson = { nick: 'Neu', visitCount: 1 };
fail = 'visitors.segments';
assert.throws(() => app._saveVisitorDirectory(next), /visitor-directory.*commit/);
assert.deepStrictEqual(copy(restart()._loadVisitorDirectory()), legacy, 'Fehlgeschlagene Migration liest unverändert das Altschema');
fail = '';
assert.strictEqual(app._saveVisitorDirectory(next), true, 'Großer Bestand muss speicherbar bleiben');
app = restart();
assert.strictEqual(app._getVisitorCount(), 401);
assert.deepStrictEqual(copy(app._loadVisitorDirectory()), next);
assert.deepStrictEqual(stored.visitors, legacy, 'Legacydaten bleiben bis zur vollständigen Migration erhalten');
next.newPerson.visitCount = 2;
assert.strictEqual(app._saveVisitorDirectory(next), true);
assert.strictEqual(restart()._getVisitorCount(), 401);
const before = copy(restart()._loadVisitorDirectory());
fail = 'visitors.segments';
next.other = { nick: 'Weiterer Gast' };
assert.throws(() => app._saveVisitorDirectory(next), /visitor-directory.*commit/);
assert.deepStrictEqual(copy(restart()._loadVisitorDirectory()), before);
fail = ''; writes = [];
assert.strictEqual(app._saveVisitorDirectory(next), true);
assert.strictEqual(restart()._getVisitorCount(), 402);
fail = 'visitors.segment.' + (stored['visitors.segments'].generation === 0 ? 1 : 0) + '.0';
assert.throws(() => app._saveVisitorDirectory(next), /visitor-directory/);
assert.strictEqual(restart()._getVisitorCount(), 402);
fail = '';
app = restart();
load('server/services/visitor-query-service.js', app);
app._attendanceHighlightLabel = () => 'Gast';
assert.strictEqual(app._getVisitorList().length, 30);
load('server/services/visitor-directory-updater.js', app);
Object.assign(app, { _isRunningInAllowedChannel: () => true, _userId: user => user.id, _userNick: () => 'Neuer Gast' });
assert.strictEqual(app._updateVisitorDirectory({ id: 'registration' }, { firstVisit: 1, lastVisit: 2, visitCount: 1 }), true);
assert.strictEqual(restart()._getVisitorCount(), 403);
app._updateVisitorDirectory({ id: 'registration' }, { firstVisit: 1, lastVisit: 3, visitCount: 2 });
assert.strictEqual(restart()._getVisitorCount(), 403);
assert.strictEqual(restart()._loadVisitorDirectory().registration.visitCount, 2);
const safe = copy(restart()._loadVisitorDirectory());
const setter = app._setAppObject;
app._setAppObject = () => { throw new Error('storage unavailable'); };
assert.throws(() => app._saveVisitorDirectory(next), /storage unavailable/);
assert.deepStrictEqual(copy(restart()._loadVisitorDirectory()), safe);
app._setAppObject = setter;
assert.strictEqual(app._isPersistencePayloadWithinLimit({ text: '界'.repeat(40000) }), false);
const diagnostics = [], notices = [];
load('server/controllers/user-joined-controller.js', app);
Object.assign(app, { _isHumanUser: () => true, _requireAllowedChannel: () => true,
  _registerUserJoin: () => { throw new Error('visitor-directory: segment write failed'); },
  _logApplicationError: text => diagnostics.push(text), _sendPrivateText: (user, text) => notices.push(text) });
assert.strictEqual(app.onUserJoined({}), false);
assert.match(diagnostics[0], /visitor-directory: segment write failed/);
assert(!notices[0].includes('segment'), 'Technische Diagnose bleibt im Log');
