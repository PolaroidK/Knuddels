const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installViews } = require('../support/backend-views');

test('bestätigt die Aktualisierung des Tageslimits in der Saisonansicht', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'backend', 'ui', 'HogMenuOverlay.js'), 'utf8');
  const sent = [], session = { sendEvent: (type, data) => sent.push({ type, data }) }, user = { getUserId: () => 1, getNick: () => 'Alex', getAppContentSession: () => session };
  const context = { HOG: { version: '1.0', core: { getChannelColours: () => ({}) }, ui: {} }, AppViewMode: { Overlay: 'overlay' }, JSON };
  const views = installViews(context); views.bind(user, session, 'menu', context.AppViewMode.Overlay);
  vm.runInNewContext(source, context, { filename: 'HogMenuOverlay.js' });
  const menu = context.HOG.ui.createMenuOverlay({ list: () => [] }, { get: () => ({}) }, { submit: () => ({ ok: true }) }, () => ({}), null, { detailsFor: () => null }, { status: () => ({ availableCents: 0 }) });
  menu.onEventReceived(user, 'hog:menu:show', { area: 'season', refreshed: true }, session);
  assert.equal(sent.at(-1).data.message, 'Tageslimit aktualisiert.');
});

test('fragt beim Öffnen der Saison das Tageslimit ab und bietet die Anpassung an', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'backend', 'ui', 'HogMenuOverlay.js'), 'utf8');
  const sent = [], session = { sendEvent: (type, data) => sent.push({ type, data }) }, user = { getUserId: () => 1, getNick: () => 'Alex', getAppContentSession: () => session };
  const context = { HOG: { version: '1.0', core: { getChannelColours: () => ({}) }, ui: {} }, AppViewMode: { Overlay: 'overlay' }, JSON };
  let statusCalls = 0;
  const views = installViews(context); views.bind(user, session, 'menu', context.AppViewMode.Overlay);
  vm.runInNewContext(source, context, { filename: 'HogMenuOverlay.js' });
  const menu = context.HOG.ui.createMenuOverlay({ list: () => [] }, { get: () => ({}) }, { submit: () => ({ ok: true }) }, () => ({}), null, { detailsFor: () => null }, { status: () => { statusCalls += 1; return { availableCents: 0 }; } });
  menu.onEventReceived(user, 'hog:menu:show', { area: 'season' }, session);
  assert.equal(statusCalls, 1); assert.match(sent.at(-1).data.message, /Knuddelzugriff öffnen/);
});

test('aktualisiert die Saisonansicht sofort nach bestätigter Spende', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'backend', 'ui', 'HogMenuOverlay.js'), 'utf8');
  const sent = [], session = { sendEvent: (type, data) => sent.push({ type, data }) }, user = { getUserId: () => 1, getNick: () => 'Alex', getAppContentSession: () => session };
  const context = { HOG: { version: '1.0', core: { getChannelColours: () => ({}) }, ui: {} }, AppViewMode: { Overlay: 'overlay' }, JSON };
  let settled;
  const views = installViews(context); views.bind(user, session, 'menu', context.AppViewMode.Overlay);
  vm.runInNewContext(source, context, { filename: 'HogMenuOverlay.js' });
  const donation = { status: () => ({ availableCents: 1600, pending: false, potCents: 100 }), donate: (entry, cents, done) => { settled = done; return { pending: true, message: 'Deine Spende wird eingezogen.' }; } };
  const menu = context.HOG.ui.createMenuOverlay({ list: () => [] }, { get: () => ({}) }, { submit: () => ({ ok: true }) }, () => ({}), null, { detailsFor: () => null }, donation);
  menu.onEventReceived(user, 'hog:menu:season-donate', { cents: 100 }, session);
  assert.match(sent.at(-1).data.message, /wird eingezogen/); settled({ message: 'Spende gutgeschrieben.' });
  assert.match(sent.at(-1).data.message, /gutgeschrieben/); assert.equal(sent.at(-1).data.seasonSupport.potCents, 100);
});
