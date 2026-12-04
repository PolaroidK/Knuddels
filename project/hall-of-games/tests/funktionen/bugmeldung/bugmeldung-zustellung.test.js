// Bugmeldungen: KCode wird neutralisiert, Bildanhänge kommen vollständig an, und nichts geht bei der Zustellung verloren oder doppelt raus.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installViews } = require('../../hilfen/backend-views');
const { plain } = require('../../hilfen/backend');

const BACKEND = path.resolve(__dirname, '../../../src/backend');
const run = (context, file) => vm.runInContext(fs.readFileSync(path.join(BACKEND, file), 'utf8'), context, { filename: path.basename(file) });
const player = id => ({ getUserId: () => id, getNick: () => 'Alex', getPersistence: () => ({ getObject: () => ({}), setObject() {} }), canShowAppViewMode: () => true, getAppContentSession: () => null });

test('Bugmeldungen neutralisieren KCode, sperren fünf Minuten, zählen ab 1 und übernehmen ein Bild', () => {
  let time = 0; const messages = [], strings = {}, numbers = {};
  const access = { exists: nick => nick === 'Polaroid', getUserId: () => 1, getUserById: () => ({ isOnline: () => true }) };
  const context = vm.createContext({ HOG: { version: '1.0', core: {} }, KnuddelsServer: { getUserAccess: () => access,
    getDefaultBotUser: () => ({ sendPrivateMessage: text => messages.push(text), sendPostMessage: (topic, text) => messages.push(text) }) } });
  vm.runInContext('String.prototype.escapeKCode = function () { return String(this).replace(/<[^>]+>/g, ""); };', context);
  run(context, 'core/HogBugReport.js');
  const storage = { getString: (key, fallback) => strings[key] || fallback, setString: (key, value) => { strings[key] = value; },
    getNumber: (key, fallback) => key in numbers ? numbers[key] : fallback, setNumber: (key, value) => { numbers[key] = value; } };
  const reports = context.HOG.core.createBugReport(() => time, storage), alex = player(77);
  assert.equal(reports.submit(alex, 'Fehler\n<kcode>mit Details', { type: 'image/jpeg', data: 'YWJj' }).ok, true);
  assert.match(messages[0], /Fehler mit Details/); assert.ok(messages.every(text => !text.includes('<kcode>')));
  assert.equal(reports.list()[0].id, '1'); assert.deepEqual(plain(reports.list()[0].image), { type: 'image/jpeg', data: 'YWJj' });
  assert.match(reports.submit(alex, 'Noch einmal').error, /fünf Minuten/);
  time = 300000; assert.equal(reports.submit(alex, 'Erneut').ok, true); assert.equal(reports.list()[0].id, '2');
});

test('das Menü setzt einen Bildanhang an der Obergrenze aus zwölf Paketen vollständig zusammen', () => {
  const sent = [], image = 'A'.repeat(80000), alex = player(1), session = { sendEvent: (type, data) => sent.push(data) };
  const context = vm.createContext({ HOG: { version: '1.0', core: { getChannelColours: () => ({}) }, ui: {} }, AppViewMode: { Overlay: 'overlay' } });
  const views = installViews(context); run(context, 'ui/HogMenuOverlay.js');
  views.attach(alex); views.bind(alex, session, 'menu', 'overlay');
  let report; const menu = context.HOG.ui.createMenuOverlay({ list: () => [] }, { get: () => ({}) }, { submit: (user, text, picture) => { report = { text, picture }; return { ok: true }; } }, () => ({}));
  for (let index = 0; index < 12; index++) {
    assert.equal(menu.onEventReceived(alex, 'hog:menu:report-image', { uploadId: 'bug12345678', index, total: 12, type: 'image/jpeg', chunk: image.slice(index * 7200, (index + 1) * 7200) }, session), true);
  }
  menu.onEventReceived(alex, 'hog:menu:report', { text: 'Mit großem Bild', imageUploadId: 'bug12345678' }, session);
  assert.equal(report.picture.data, image); assert.equal(report.text, 'Mit großem Bild'); assert.match(sent.at(-1).message, /Danke/);
});

function delivery(external, fixed) {
  const data = {}, context = vm.createContext({ HOG: { core: { random: { index: () => 7 } } }, HOG_BUG_RECEIVER_DEFAULT: fixed, setTimeout: () => 1, clearTimeout() {},
    KnuddelsServer: { getPersistence: () => ({ getString: (key, fallback) => data[key] || fallback, setString: (key, value) => { data[key] = value; } }) } });
  run(context, 'core/HogBugReportDelivery.js');
  const value = context.HOG.core.createBugReportDelivery(() => 100, null, external);
  if (!fixed) value.configure({ url: 'https://hog.example.test', token: 'a'.repeat(40) });
  return value;
}
const report = extra => ({ id: 'bug-17', nick: 'Alex', text: 'Fehler', at: 5, version: '1.0', ...extra });

test('die Zustellung sendet mit Token, bestätigt einmal und behält Unzustellbares in der Warteschlange', () => {
  const requests = [], delivered = [];
  const ok = delivery({ canAccessURL: () => true, postURL: (url, options) => { requests.push({ url, options }); options.onSuccess(); } }, { url: 'https://hog.example.test', token: 'b'.repeat(40) });
  ok.setDeliveredHandler(entry => delivered.push(entry.id)); ok.enqueue(report());
  assert.equal(requests[0].url, 'https://hog.example.test/report'); assert.equal(requests[0].options.header['X-HOG-Bug-Token'], 'b'.repeat(40));
  assert.deepEqual([delivered, ok.status().queued], [['bug-17'], 0]);

  let posts = 0; const silent = delivery({ canAccessURL: () => true, postURL: () => { posts++; } });
  silent.enqueue(report({ id: undefined })); silent.enqueue(report({ id: undefined, version: '' }));
  assert.equal(posts, 1, 'Eine bereits eingereihte Meldung wird nicht doppelt zugestellt.');
  for (const external of [{ canAccessURL: () => false }, { canAccessURL: () => { throw new Error('offline'); } }]) {
    const value = delivery({ ...external, postURL: () => assert.fail('darf nicht senden') }); value.enqueue(report()); assert.equal(value.status().queued, 1);
  }
  const refused = delivery({ canAccessURL: () => true, postURL: (url, options) => options.onFailure('', { getResponseCode: () => 401 }) });
  refused.enqueue(report()); assert.match(refused.status().error, /HTTP 401/); assert.equal(refused.status().queued, 1);
  assert.match(refused.configure({ url: 'http://unsicher.test', token: 'kurz' }).error, /Cloud-Adresse/);
});

test('ein Bild an der Obergrenze geht in Paketen bis 7000 Zeichen getrennt vom Bericht an den Empfänger', () => {
  const requests = [], image = 'A'.repeat(80000);
  const value = delivery({ canAccessURL: () => true, postURL: (url, options) => { requests.push({ url, data: options.data }); options.onSuccess(); } });
  value.enqueue(report({ image: { type: 'image/jpeg', data: image } }));
  const images = requests.filter(request => request.url.endsWith('/image')), sent = JSON.parse(requests.find(request => request.url.endsWith('/report')).data.report);
  assert.equal(images.length, 12); assert.ok(images.every(request => request.data.chunk.length <= 7000));
  assert.equal(images.map(request => request.data.chunk).join(''), image);
  assert.deepEqual([sent.image, sent.imageUpload, value.status().queued], [undefined, 'bug-17', 0]);
});
