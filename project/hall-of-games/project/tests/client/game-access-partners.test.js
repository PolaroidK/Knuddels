const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createElement: baseElement } = require('../support/client-dom');

function setup() {
  function createElement(tag) {
    const node = baseElement(tag);
    Object.assign(node, { value: '', type: tag === 'textarea' ? 'textarea' : 'text', checked: false, setCustomValidity() {}, focus() {}, reportValidity() {} });
    node.dispatchEvent = event => { node.dispatch(event.type, event); if (event.bubbles && node.parentNode) { node.parentNode.dispatchEvent(event); } };
    node.querySelectorAll = selector => {
      const result = [];
      function visit(current) { current.children.forEach(child => { if (selector.split(',').some(part => child.matches(part))) { result.push(child); } visit(child); }); }
      visit(node); return result;
    };
    return node;
  }
  const context = { document: { createElement }, Event: function (type, options) { this.type = type; Object.assign(this, options); }, navigator: {} };
  context.window = context;
  for (const name of ['game-access-drafts', 'game-access-template-editor', 'game-access-channel-messages', 'game-access-partners']) {
    vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../src/client/app/' + name + '.js'), 'utf8'), context, { filename: name });
  }
  const root = createElement('section'), sent = [], state = { partnerAds: { enabled: false, intervalMinutes: 60, channels: ['MischWerk', 'OnlyMen'].map(name => ({ name, templates: [1, 2, 3].map(number => name + ' Werbetext Nummer ' + number) })) } };
  const tools = {
    node(tag, text, className) { const node = createElement(tag); if (text !== undefined) { node.textContent = text; } if (className) { node.className = className; } return node; },
    button(text, action, className, disabled) { const node = tools.node('button', text, className); node.disabled = !!disabled; node.addEventListener('click', event => action.call(node, event)); return node; },
    send(type, data) { sent.push({ type, data }); }, confirm(title, detail, label, action) { action(); }
  };
  function render() { context.HogAccessDrafts.capture(root); root.textContent = ''; context.HogAccessPartners.render(root, state, tools); context.HogAccessDrafts.mount(root, () => {}); }
  function form(index) { return root.querySelectorAll('form')[index + 1]; }
  function click(form, text) { const button = form.querySelectorAll('button').find(value => value.textContent === text); assert.ok(button, text); button.dispatch('click'); }
  function edit(field, value) { field.value = value; field.dispatchEvent(new context.Event('input', { bubbles: true })); }
  render(); return { context, root, state, sent, tools, render, form, click, edit };
}

test('zeigt drei getrennte Partnerbereiche mit je vier Plätzen und sechs freigegebenen Starttexten', () => {
  const v = setup();
  assert.equal(v.root.querySelectorAll('form').length, 4);
  assert.deepEqual([0, 1, 2].map(index => v.form(index).querySelectorAll('textarea').length), [3, 3, 0]);
  v.click(v.form(0), 'Werbetext hinzufügen'); v.click(v.form(0), 'Werbetext hinzufügen');
  assert.equal(v.form(0).querySelectorAll('textarea').length, 4);
  assert.equal(v.form(0).querySelectorAll('button').find(button => button.textContent === 'Werbetext hinzufügen').disabled, true);
  assert.match(v.form(0).textContent, /4 von 4 Varianten/);
  assert.equal(v.form(1).querySelectorAll('textarea').length, 3);
});

test('speichert nur den ausgewählten Channel und erhält ungespeicherte Texte der anderen Bereiche', () => {
  const v = setup();
  v.edit(v.form(1).querySelector('textarea'), 'Ein noch ungespeicherter OnlyMen-Text.');
  v.edit(v.form(0).querySelector('textarea'), 'Ein neu gespeicherter MischWerk-Text.');
  v.click(v.form(0), 'Partnerchannel 1 speichern');
  const request = v.sent.at(-1);
  assert.equal(request.type, 'hog:access:save-partner-channel'); assert.equal(request.data.index, 0);
  assert.equal(request.data.channel.name, 'MischWerk'); assert.equal(request.data.channel.templates.length, 3);
  v.context.HogAccessDrafts.capture(v.root); v.context.HogAccessDrafts.begin('partner-channel-0');
  v.state.partnerAds.channels[0] = JSON.parse(JSON.stringify(request.data.channel));
  v.context.HogAccessDrafts.finish('partner-channel-0', true, 'Gespeichert'); v.render();
  assert.equal(v.form(1).querySelector('textarea').value, 'Ein noch ungespeicherter OnlyMen-Text.');
  assert.equal(v.form(0).querySelector('textarea').value, 'Ein neu gespeicherter MischWerk-Text.');
  assert.equal(v.context.HogAccessDrafts.dirty(), true);
});

test('richtet den dritten Partner ein und erlaubt das Leeren eines einzelnen Bereichs', () => {
  const v = setup(); v.edit(v.form(2).querySelector('input'), 'Dritter Partner');
  v.click(v.form(2), 'Werbetext hinzufügen'); v.edit(v.form(2).querySelector('textarea'), 'Ein eigener Werbetext für Partner drei.');
  v.click(v.form(2), 'Partnerchannel 3 speichern');
  assert.equal(v.sent.at(-1).data.channel.name, 'Dritter Partner'); assert.equal(v.sent.at(-1).data.channel.templates.length, 1);
  while (v.form(1).querySelectorAll('textarea').length) { v.click(v.form(1), 'Entfernen'); }
  v.click(v.form(1), 'Partnerchannel 2 speichern');
  assert.equal(v.sent.at(-1).data.channel.templates.length, 0);
  assert.equal(v.form(0).querySelectorAll('textarea').length, 3);
});

test('speichert Versandeinstellungen separat ohne Textentwürfe mitzuschicken', () => {
  const v = setup(), settings = v.root.querySelector('form');
  v.edit(v.form(1).querySelector('textarea'), 'Ein ungespeicherter Partnertext.');
  settings.querySelector('select').value = '30'; settings.querySelector('input').checked = true;
  v.click(settings, 'Versandeinstellungen speichern');
  assert.deepEqual(JSON.parse(JSON.stringify(v.sent.at(-1))), { type: 'hog:access:save-partner-ads', data: { settings: { enabled: true, intervalMinutes: 30 } } });
});

test('erhält die bisherige Grenze von zwölf Varianten und mindestens einem Text für andere Nachrichten', () => {
  const v = setup(), root = v.tools.node('section');
  const form = v.context.HogAccessTextEditor.variants(root, v.tools, { key: 'reminders', title: 'Hinweise', label: 'Hinweis', detail: '', values: ['Ein vorhandener Hinweis.'], add: 'Hinzufügen', save: 'Speichern', example: 'Ein neuer Channel-Hinweis.', submit() {} });
  for (let index = 0; index < 13; index++) { v.click(form, 'Hinzufügen'); }
  assert.equal(form.querySelectorAll('textarea').length, 12); assert.match(form.textContent, /12 von 12 Varianten/);
  while (form.querySelectorAll('textarea').length > 1) { v.click(form, 'Entfernen'); }
  assert.equal(form.querySelector('.remove-template').disabled, true); v.click(form, 'Entfernen');
  assert.equal(form.querySelectorAll('textarea').length, 1);
});

test('zeigt den flexiblen Channelnamen sofort in der Linkvorschau und speichert den dynamischen Platzhalter', () => {
  const v = setup(), form = v.form(0), area = form.querySelector('textarea');
  v.edit(area, 'Gute Musik findet ihr in {Channel}.');
  assert.equal(form.querySelector('.preview-output').textContent, 'Gute Musik findet ihr in °>MischWerk|/go MischWerk<°.');
  v.edit(form.querySelector('input'), 'Neuer Musikchannel');
  assert.equal(form.querySelector('.preview-output').textContent, 'Gute Musik findet ihr in °>Neuer Musikchannel|/go Neuer Musikchannel<°.');
  v.click(form, 'Partnerchannel 1 speichern');
  assert.equal(v.sent.at(-1).data.channel.name, 'Neuer Musikchannel');
  assert.equal(v.sent.at(-1).data.channel.templates[0], 'Gute Musik findet ihr in {Channel}.');
});

test('sendet die Aktivierung nur für den gewählten Partnerchannel', () => {
  const v = setup(), form = v.form(0);
  const toggle = form.querySelectorAll('input').find(input => input.name === 'enabled');
  assert.equal(toggle.checked, true);
  toggle.checked = false;
  v.click(form, 'Partnerchannel 1 speichern');
  const request = v.sent.at(-1);
  assert.equal(request.type, 'hog:access:save-partner-channel');
  assert.equal(request.data.index, 0);
  assert.equal(request.data.channel.enabled, false);
  assert.equal(request.data.channel.name, 'MischWerk');
  assert.equal(request.data.channel.templates.length, 3);
  assert.equal(v.form(1).querySelectorAll('input').find(input => input.name === 'enabled').checked, true);
});
