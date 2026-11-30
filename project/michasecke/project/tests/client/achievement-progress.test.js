'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
function element(tag) {
  return { tag, children: [], attributes: {}, appendChild(child) { this.children.push(child); },
    setAttribute(key, value) { this.attributes[key] = value; } };
}
const grid = element('div');
const achievements = [
  { id: 'locked', title: 'Stammgast', description: 'Zehn Besuche.', progress: { current: 3, target: 10, label: '3 / 10' } },
  { id: 'unlocked', title: 'Hereingeschaut', unlockedAt: 1, progress: { current: 1, target: 1 } },
  { id: 'unknown', title: 'Unbekannt' },
  { id: 'invalid', title: 'Ungültig', progress: { current: 1, target: 0 } }
];
const M = {
  store: { achievements: { achievements } }, slicePage: items => ({ items, total: 1 }),
  byId: () => grid, clear: node => { node.children = []; }, pager() {}, formatDate: () => 'Datum',
  make: (tag, className, textContent) => Object.assign(element(tag), { className, textContent })
};
vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../src/client/views/achievements.js'), 'utf8'), {
  window: { MichaseckeClient: M }, document: { createElement: element }
});
M.renderAchievements();
const copy = index => grid.children[index].children[1];
const bar = copy(0).children.find(node => node.tag === 'progress');
assert.strictEqual(bar.value, 3);
assert.strictEqual(bar.max, 10);
assert.strictEqual(bar.attributes['aria-label'], 'Stammgast: 3 / 10');
assert(!copy(1).children.some(node => node.tag === 'progress'));
assert(!copy(2).children.some(node => node.tag === 'progress'), 'Ohne Daten darf kein Fortschritt erfunden werden.');
assert(!copy(3).children.some(node => node.tag === 'progress'));
assert(copy(2).children.some(node => /unbekannt/.test(node.textContent || '')));
