const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { createElement } = require('../support/client-dom');

function setup() {
  const root = { forms: [], querySelectorAll: () => root.forms };
  const document = { createElement };
  const context = { window: {}, document, Event: function (type) { this.type = type; } };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../src/client/app/game-access-drafts.js'), 'utf8'), context);
  const drafts = context.window.HogAccessDrafts;
  function form(key, texts, remote = texts) {
    const value = createElement('form'); value.dataset.draft = key; value.dataset.server = JSON.stringify(remote);
    value.controls = texts.map((text) => Object.assign(createElement('textarea'), { name: 'template', type: 'textarea', value: text, checked: false, dispatchEvent: () => {} }));
    value.querySelectorAll = () => value.controls;
    value.dispatchEvent = (event) => value.dispatch(event.type);
    return value;
  }
  function mount(value) { root.forms = [value]; drafts.mount(root, () => {}); return value; }
  function edit(value, text) { value.controls[0].value = text; value.dispatch('input'); }
  return { root, drafts, form, mount, edit };
}

test('erhält getrennte Tageszeitentwürfe bei Navigation und neuen Serverdaten', () => {
  const v = setup(), day = v.mount(v.form('greetings-day', ['Guten Tag, {nick}!']));
  v.edit(day, 'Mein Tagesentwurf für {nick}!'); v.drafts.capture(v.root);
  const night = v.mount(v.form('greetings-night', ['Gute Nacht, {nick}!'])); v.edit(night, 'Mein Nachtentwurf für {nick}!'); v.drafts.capture(v.root);
  const restored = v.mount(v.form('greetings-day', ['Server hat den Tag geändert, {nick}!']));
  assert.equal(restored.controls[0].value, 'Mein Tagesentwurf für {nick}!');
  assert.match(restored.querySelector('.draft-status').textContent, /neue Serverdaten/);
  v.drafts.capture(v.root);
  const restoredNight = v.mount(v.form('greetings-night', ['Gute Nacht, {nick}!']));
  assert.equal(restoredNight.controls[0].value, 'Mein Nachtentwurf für {nick}!'); assert.equal(v.drafts.dirty(), true);
});

test('bestätigt nur den gesendeten Stand und erhält währenddessen weiter bearbeiteten Text', () => {
  const v = setup(), form = v.mount(v.form('results', ['Original']));
  v.edit(form, 'Gesendeter Text'); v.drafts.begin('results'); v.edit(form, 'Neuerer lokaler Text');
  v.drafts.finish('results', true, 'Gespeichert');
  const restored = v.mount(v.form('results', ['Gesendeter Text']));
  assert.equal(restored.controls[0].value, 'Neuerer lokaler Text'); assert.equal(v.drafts.dirty(), true);
});

test('trennt laufende Anfrage, abgewiesenes Speichern und bestätigten Erfolg', () => {
  const v = setup(), form = v.mount(v.form('results', ['Original'])); v.edit(form, 'Entwurf'); v.drafts.begin('results');
  let restored = v.mount(v.form('results', ['Original'])); assert.match(restored.querySelector('.draft-status').textContent, /Wird gespeichert/);
  v.drafts.finish('results', false, 'Speicherung verweigert'); restored = v.mount(v.form('results', ['Original']));
  assert.equal(restored.controls[0].value, 'Entwurf'); assert.match(restored.querySelector('.draft-status').textContent, /verweigert/); assert.equal(v.drafts.dirty(), true);
  v.drafts.begin('results'); v.drafts.finish('results', true, 'Gespeichert'); restored = v.mount(v.form('results', ['Entwurf']));
  assert.equal(v.drafts.dirty(), false); assert.match(restored.querySelector('.draft-status').textContent, /Speichern bestätigt/);
});

test('erhält hinzugefügte und entfernte Varianten über den nächsten Aufbau', () => {
  const v = setup(), form = v.mount(v.form('results', ['Erste', 'Zweite'])); form.controls.pop(); form.dispatch('draftchange'); v.drafts.capture(v.root);
  assert.deepEqual(Array.from(v.drafts.templates('results', ['Server eins', 'Server zwei'])), ['Erste']);
  form.controls.push({ name: 'template', type: 'textarea', value: 'Neue Variante', checked: false }); form.dispatch('draftchange'); v.drafts.capture(v.root);
  assert.deepEqual(Array.from(v.drafts.templates('results', [])), ['Erste', 'Neue Variante']);
});
