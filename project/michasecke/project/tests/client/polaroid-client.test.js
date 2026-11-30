'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.resolve(__dirname, '..', '..', 'src', 'client');
function element() { return { children: [], appendChild(child) { this.children.push(child); }, setAttribute(name, value) { this[name] = String(value); } }; }
const elements = { polaroidGrid: element(), polaroidPager: element(), polaroidStatus: element() };
const M = {
  store: { moments: { entries: [{ icon: 'polaroid-snackChaos', type: 'snackChaos', title: 'Testmoment', description: 'Beschreibung', accent: 'amber', nicks: ['Alex'], createdAt: 1 }], page: 0, pages: 2 } },
  byId: id => elements[id], clear: target => { target.children = []; },
  make: (tag, cls, text) => Object.assign(element(), { tag, className: cls, textContent: text }),
  formatDate: () => 'Datum', setStatus: () => {}, send: (type, data) => { M.sent = { type, data }; }
};
const context = { window: { MichaseckeClient: M }, Number, document: { createElement: () => element() } };
vm.runInNewContext(fs.readFileSync(path.join(root, 'views', 'polaroids.js'), 'utf8'), context);
M.renderPolaroids();
assert.strictEqual(elements.polaroidGrid.children[0].children[1].children[0].textContent, 'Testmoment');
vm.runInNewContext(fs.readFileSync(path.join(root, 'interactions', 'polaroid-interactions.js'), 'utf8'), context);
M.bindPolaroidInteractions();
const button = { disabled: false, getAttribute: () => '1' };
elements.polaroidPager.onclick({ target: { closest: () => button } });
assert.strictEqual(M.sent.type, 'getPolaroidPage');
assert.strictEqual(M.sent.data.page, 1);
