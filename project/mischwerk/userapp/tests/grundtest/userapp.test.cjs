// Stufe 2: Grundtest der UserApp im echten zentralen AppRunner mit steuerbarer Uhr. Ein Hörer betritt den Channel,
// schickt einen Musikwunsch, die App startet neu und reicht den Wunsch signiert ein; der Hörer erhält die Quittung.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { tempDir } = require('../../../../tools/testing/paths.cjs');
const { createClock } = require('../../../../tools/testing/clock.cjs');
const { emulatorRoot } = require('../../../../tools/userapp-paths.cjs');

const { AppRunner } = require(path.join(emulatorRoot, 'runtime/appRunner'));
const app = path.resolve(process.env.MISCHWERK_TEST_UPLOAD || path.join(__dirname, '../../app'));
const url = 'https://radio-mischwerk.web.app/api/publishKnuddelsState';
const secret = 'synthetic_grundtest_' + 'x'.repeat(44);

function readConfig() {
  return Object.fromEntries(fs.readFileSync(path.join(app, 'app.config'), 'utf8').split(/\r?\n/)
    .filter(line => /^\s*[^#\s][^=]*=/.test(line))
    .map(line => { const offset = line.indexOf('='); return [line.slice(0, offset).trim(), line.slice(offset + 1).trim()]; }));
}

// Zentraler AppRunner; Timer und Date der App laufen über die steuerbare Uhr. Timer einer beendeten
// App-Generation verfallen wie auf dem echten AppServer.
function startApp(t) {
  const clock = createClock({ now: Date.parse('2026-12-02T18:00:00Z') });
  const runner = new AppRunner(app, readConfig(), { persistenceRoot: tempDir('mischwerk', { t, prefix: 'grundtest-' }), accessibleDomains: [] });
  const events = [], errors = [], posts = [];
  let generation = 0, position = 0;
  runner._buildContext = function () {
    const context = AppRunner.prototype._buildContext.call(this), own = ++generation;
    const guard = callback => (...args) => {
      if (runner._stopped || own !== generation) return;
      try { callback(...args); } catch (error) { errors.push('Timer: ' + error.message); }
    };
    const timers = {
      setTimeout: (callback, delay, ...args) => clock.setTimeout(guard(callback), delay, ...args),
      setInterval: (callback, delay, ...args) => clock.setInterval(guard(callback), delay, ...args),
      clearTimeout: clock.clearTimeout, clearInterval: clock.clearInterval,
    };
    Object.assign(context, timers, { Date: clock.Date });
    Object.assign(context.KnuddelsServer, timers);
    return context;
  };
  runner.setEventHandler({ onLog(level, message) { if (level === 'error') errors.push(message); },
    onPublicMessage() {}, onPrivateMessage() {}, onPostMessage() {}, onNicklistIconUpdate() {},
    onSessionEvent(nick, sessionId, type, data) { events.push({ nick, type, data }); } });
  runner.appPersistence.objects['mischwerk.android.private.v1'] = { enabled: true, runtimeVerified: true, syncSecret: secret, syncUrl: url, revision: 0 };
  // Nur der bekannte Modellport ist erlaubt; kein echtes Netz. Die Antwort kommt 20 ms später.
  runner.externalServerAccess.canAccessURL = target => target === url;
  runner.externalServerAccess.getURL = () => { throw new Error('Unerwarteter externer GET'); };
  runner.externalServerAccess.postURL = (target, parameters) => {
    assert.equal(target, url);
    const data = parameters.data;
    assert.deepEqual(Object.keys(data).sort(), ['nonce', 'payload', 'sig', 'ts']);
    assert.equal(data.sig, crypto.createHmac('sha256', secret).update('v1.' + data.ts + '.' + data.nonce + '.' + data.payload).digest('hex'));
    const body = JSON.parse(data.payload);
    assert.equal(body.nativeConfig, undefined, 'Keine privaten Verbindungsdaten im Auftrag');
    posts.push({ body, at: clock.now() });
    clock.setTimeout(() => {
      const now = clock.now();
      parameters.onSuccess(JSON.stringify({ contractVersion: 2, accepted: true, serverTime: now,
        station: { contractVersion: 2, authority: 'studio', protocolEpoch: 'grundtest', revision: 1, broadcastState: 'live', onAir: true,
          wishboxOpen: true, moderatorNick: 'DJ-Test', topic: 'Grundtest', updatedAt: now, validUntil: now + 45000 },
        wishReceipts: body.wishSubmissions.map(row => ({ submissionId: row.submissionId, accepted: true, state: 'queued', position: ++position, error: null })),
        ownWishStatuses: [], deletionReceipts: [], broadcastEvents: [], eventCursor: 'initial',
        nickAccessPage: { snapshotId: 'roster-' + now, revision: 'a'.repeat(64), snapshotAt: now, validUntil: now + 45000, items: [], nextCursor: null, complete: true },
      }), { getResponseCode: () => 200, getURLString: () => url });
    }, 20);
  };
  t.after(() => runner.shutdown());
  runner.start();
  return { runner, clock, events, errors, posts };
}

const radioSession = runner => [...runner.sessions.values()].find(session => session._viewModeName === 'Headerbar');

test('Hörer betritt den Channel, wünscht sich einen Titel und erhält nach einem Neustart die angenommene Quittung', t => {
  const f = startApp(t);
  f.clock.advance(100);
  assert.equal(f.posts.length, 1, 'Der Start meldet den Zustand einmal an die Zentrale');
  assert.deepEqual(f.runner.getRegisteredCommands().sort(), ['mw', 'settopic', 'update']);

  f.runner.userJoin('Musikfreund', 'Unknown', 30, {}, 'Browser', false);
  const radio = radioSession(f.runner);
  assert.ok(radio, 'Hörer erhält das Radio in der Channelleiste');
  f.runner.handleClientEvent('Musikfreund', radio._sessionId, 'mw:wish.submit', { submissionId: 'grundtest-1', text: 'Lieblingsband – Unser Song' });
  assert.equal(f.posts.length, 1, 'Die Abgabe wartet auf den Mindestabstand von zehn Sekunden');
  const receipts = () => f.events.filter(row => row.type === 'mw:wish.receipt' && row.nick === 'Musikfreund').map(row => row.data);
  assert.equal(receipts().length, 1);
  assert.equal(receipts()[0].pending, true, 'Die lokale Outbox ist noch keine Annahme');

  f.runner.restart();
  assert.ok(radioSession(f.runner), 'Nach dem Neustart ist das Radio wieder offen');
  f.clock.advance(10000);
  assert.equal(f.posts.length, 2, 'Nach dem Neustart genau ein weiterer signierter Auftrag');
  assert.deepEqual(f.posts[1].body.wishSubmissions.map(row => [row.text, row.displayName]), [['Lieblingsband – Unser Song', 'Musikfreund']],
    'Der Wunsch übersteht den Neustart');

  assert.equal(receipts().length, 2);
  assert.deepEqual(receipts()[1], { submissionId: 'grundtest-1', accepted: true, message: 'Dein Musikwunsch wurde an die Moderation gesendet.' },
    'Erst die Antwort der Zentrale bestätigt den Wunsch');
  assert.deepEqual(f.errors, []);
});
