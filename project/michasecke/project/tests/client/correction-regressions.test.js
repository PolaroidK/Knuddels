'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.resolve(__dirname, '../../src/client');
function load(file, globals) { vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), globals); }
function element() { return { children: [], get firstChild() { return this.children[0] || null; }, classList: { toggle() {} }, appendChild(child) { this.children.push(child); }, setAttribute() {}, textContent: '' }; }
for (const file of ['app/module-loader.js', 'app/overlay-module-loader.js']) {
  const scripts = [], status = element(), errors = [];
  const document = { createElement: element, getElementById: () => status, body: { appendChild: script => scripts.push(script) } };
  load(file, { document, console: { error: message => errors.push(message) } });
  assert.strictEqual(typeof scripts[0].onerror, 'function', file + ' braucht einen Fehlerpfad');
  scripts[0].onerror();
  assert.strictEqual(scripts.length, 1, 'Nach einem Fehler keine weitere Initialisierung');
  assert.match(status.textContent, /geladen/);
  assert(errors[0].includes('state/panel-state.js'));
}
assert(fs.readFileSync(path.join(root, 'templates/visitors-template.js'), 'utf8').includes('id="visitorPager"'));
const elements = {};
const client = { store: { shell: {}, visitors: { visitors: [{ nick: 'Gast' }], visitorsTotal: 401 }, guestbook: { guestbookTotal: 1 } },
  guestbookState: { mode: 'entries', loadedPage: 0, entries: [{ nick: 'Gast', userId: '1' }] }, page: { guestbook: 0, visitors: 0 }, pager: () => {},
  byId: id => elements[id] || (elements[id] = element()), clear: node => { node.children = []; }, make: element, formatDate: () => '' };
load('views/guestbook.js', { window: { MichaseckeClient: client } });
assert.doesNotThrow(() => client.renderGuestbook(), 'guestbookView darf vor panelShell eintreffen');
load('views/visitors.js', { window: { MichaseckeClient: client }, document: { createTextNode: element } });
client.renderVisitors();
assert.strictEqual(client.page.visitors, 0);
assert.strictEqual(elements.visitorList.children.length, 1);
