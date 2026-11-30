'use strict';
const assert = require('assert');
const load = require('../support/load-app-module');
const App = {};
load('server/domain/panel-page-size.js', App);
load('server/projections/guestbook-projection.js', App);
load('server/projections/guestbook-page-projection.js', App);

const entries = Array.from({ length: 7 }, (_, index) => ({ id: String(index), nick: 'Alex', text: 'Hallo' }));
assert.strictEqual(App._countPanelPages(0), 1);
assert.strictEqual(App._countPanelPages(App.panelPageSize), 1);
assert.strictEqual(App._countPanelPages(App.panelPageSize + 1), 2);

// Jede Grußseite enthält genau einen Eintrag; die erste Clientseite bleibt das Formular.
const overview = App._projectGuestbookView(entries);
assert.strictEqual(overview.guestbook.length, 1);
assert.strictEqual(overview.guestbookTotal, 7);
assert.strictEqual(overview.guestbookPages, 7);

const page = App._projectGuestbookPage(entries, 1);
assert.strictEqual(page.entries.length, 1);
assert.strictEqual(page.totalPages, overview.guestbookPages);
assert.strictEqual(page.page, 1);
assert.strictEqual(page.entries[0].id, '1');

// Letzte Seite bleibt angeschnitten, Seitenindex wird begrenzt.
const last = App._projectGuestbookPage(entries, 99);
assert.strictEqual(last.page, 6);
assert.strictEqual(last.entries.length, 1);

const empty = App._projectGuestbookView([]);
assert.strictEqual(empty.guestbookPages, 1);
assert.strictEqual(App._projectGuestbookPage([], 0).totalPages, 1);
