// Gespeicherte Verwaltungstexte und Entwürfe gehen weder durch Speichern noch durch Transportfehler verloren.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadBackend, plain } = require('../../hilfen/backend');
const { createElement } = require('../../hilfen/client-dom');

const CLIENT = path.resolve(__dirname, '../../../src/client/app');

test('Sperr-, Einstiegs- und Updatetexte bleiben gespeichert und ungültige Vorlagen ersetzen nichts', () => {
  const values = {}, published = [], storage = { getString: (key, fallback) => key in values ? values[key] : fallback, setString: (key, value) => { values[key] = value; } };
  values['hog:game-access-announcements'] = JSON.stringify([{ key: 'locked', text: '{{game}} wartet gerade auf ein Update.' }, { key: 'opened', text: '{{game}} ist jetzt wieder spielbar.' }]);
  const { HOG } = loadBackend(['core/HogGameAccessAnnouncements.js', 'core/HogChannelCommandLinks.js', 'core/HogUpdateAnnouncement.js'], { core: [], globals: { KnuddelsServer: { getPersistence: () => storage } } });
  const access = HOG.core.createGameAccessAnnouncements(), templates = access.templates();
  assert.equal(access.message({ title: 'Knuno' }, true), 'Knuno wartet gerade auf ein Update.', 'Ältere gespeicherte Texte bleiben erhalten.');
  templates[2].text = 'Die Spieleübersicht ist gerade nicht verfügbar. Bitte melde dich beim Channelteam.';
  assert.equal(access.saveTemplates(templates).error, undefined);
  assert.equal(access.saveTemplates(templates.slice(0, 2)).error, undefined);
  assert.equal(access.entryUnavailableMessage(), templates[2].text);
  for (const invalid of [[{ key: 'locked', text: 'Ohne Platzhalter' }], templates.map((entry, index) => index === 2 ? { ...entry, text: '' } : entry)]) {
    const before = JSON.stringify(values); assert.ok(access.saveTemplates(invalid).error); assert.equal(JSON.stringify(values), before);
  }

  const update = HOG.core.createUpdateAnnouncement(storage, { getDefaultBotUser: () => ({ sendPublicMessage: text => published.push(text) }) });
  update.save('🔄 Die Hall of Games startet gleich neu. Mit {Newsletter} bleibst du informiert.');
  update.saveButler('🔄 Der HOG-Butler startet jetzt neu; gleich geht es weiter.');
  assert.equal(update.butlerText(), '🔄 Der HOG-Butler startet jetzt neu; gleich geht es weiter.');
  assert.equal(update.publish(), true);
  assert.deepEqual(published, ['🔄 Die Hall of Games startet gleich neu. Mit °>Newsletter|/newsletter<° bleibst du informiert.']);
});

function drafts() {
  const root = { forms: [], querySelectorAll: () => root.forms }, context = { window: {}, document: { createElement }, Event: function (type) { this.type = type; } };
  vm.runInNewContext(fs.readFileSync(path.join(CLIENT, 'game-access-drafts.js'), 'utf8'), context);
  const api = context.window.HogAccessDrafts;
  const form = (key, texts) => {
    const value = createElement('form'); value.dataset.draft = key; value.dataset.server = JSON.stringify(texts);
    value.controls = texts.map(text => Object.assign(createElement('textarea'), { name: 'template', type: 'textarea', value: text, checked: false, dispatchEvent: () => {} }));
    value.querySelectorAll = () => value.controls; value.dispatchEvent = event => value.dispatch(event.type);
    return value;
  };
  const mount = value => { root.forms = [value]; api.mount(root, () => {}); return value; };
  const edit = (value, text) => { value.controls[0].value = text; value.dispatch('input'); };
  return { api, form, mount, edit };
}

test('Entwürfe bleiben bei abgewiesenem Speichern und Weiterbearbeitung erhalten; bestätigt wird nur der gesendete Stand', () => {
  const v = drafts();
  let form = v.mount(v.form('results', ['Original'])); v.edit(form, 'Entwurf'); v.api.begin('results');
  v.api.finish('results', false, 'Speicherung verweigert');
  form = v.mount(v.form('results', ['Original']));
  assert.equal(form.controls[0].value, 'Entwurf'); assert.equal(v.api.dirty(), true);
  v.edit(form, 'Gesendeter Text'); v.api.begin('results'); v.edit(form, 'Neuerer lokaler Text');
  v.api.finish('results', true, 'Gespeichert');
  form = v.mount(v.form('results', ['Gesendeter Text']));
  assert.equal(form.controls[0].value, 'Neuerer lokaler Text'); assert.equal(v.api.dirty(), true);
});

test('die Verwaltung sendet jede Änderung einmal und meldet Speichern nur nach zugehöriger Serverbestätigung', () => {
  const ids = {}, listeners = {}, sent = [], finished = [], timers = [];
  for (const id of ['access-tabs', 'access-content', 'access-message', 'access-role', 'access-done', 'access-draft-status', 'access-scroll-hint']) ids[id] = createElement('section');
  ids['access-content'].contains = target => !!target && target.closest('section') === ids['access-content'];
  Object.assign(ids['access-content'], { scrollTop: 0, scrollHeight: 300, clientHeight: 200 });
  const context = { document: { createElement, getElementById: id => ids[id], activeElement: null }, Client: { pageData: { moderator: true, manager: true } }, addEventListener: () => {},
    setTimeout: fn => timers.push(fn), clearTimeout: () => {}, HogAccessConfirm: () => {},
    HogClientTransport: { send: (type, data) => { sent.push({ type, data }); return true; }, listen: (type, fn) => { listeners[type] = fn; } },
    HogAccessDrafts: { capture: () => {}, mount: () => {}, begin: () => {}, finish: (...args) => finished.push(args), dirty: () => true },
    HogAccessViews: { render: (root, area, state, reports, tools) => {
      root.textContent = ''; const form = createElement('form'); form.dataset.draft = 'example';
      form.appendChild(tools.button('Speichern', () => tools.send('hog:access:save-results', { templates: ['Beispiel'] }), 'primary')); root.appendChild(form);
    } } };
  context.window = context;
  vm.runInNewContext(fs.readFileSync(path.join(CLIENT, 'game-access.js'), 'utf8'), context);
  const save = () => ids['access-content'].querySelector('button').dispatch('click');
  const saves = () => sent.filter(event => event.type === 'hog:access:save-results');
  save(); save();
  assert.equal(saves().length, 1, 'Doppelte Anfrage gesperrt.');
  listeners['hog:access:state']({ message: 'Fremde Antwort', actionResult: { requestId: 'fremd', ok: true } });
  timers[0]();
  assert.equal(finished.length, 0, 'Fremde oder ausbleibende Bestätigung gilt nicht als gespeichert.');
  assert.match(ids['access-message'].textContent, /keine Serverbestätigung/);
  listeners['hog:access:state']({ message: 'Serverfehler', actionResult: { requestId: saves()[0].data.requestId, ok: false } });
  assert.deepEqual(plain(finished), [['example', false, 'Serverfehler']]);
  context.HogClientTransport.send = () => false; save();
  assert.equal(finished[1][1], false); assert.match(ids['access-message'].textContent, /nicht gesendet/);
});
