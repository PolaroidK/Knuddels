// Stufe 3: Kontaktanzeigen kommen innerhalb der Eventgrenze vollständig an und werden als Text dargestellt.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHarness, assembled, ROOT } = require('../../hilfen/plattform');

test('50 maximal lange Anzeigen kommen vollständig in Paketen unterhalb der Eventgrenze an', () => {
  const h = createHarness();
  for (let id = 1; id <= 50; id++) {
    h.seedProfile(h.user(id), { alias: 'a'.repeat(24), about: 'b'.repeat(240), tags: ['Bär', 'Twink', 'Daddy'], customTags: ['x'.repeat(20), 'y'.repeat(20), 'z'.repeat(20)] });
  }
  h.start();
  h.receive(h.users[0], 'openLounge'); h.receive(h.users[0], 'refreshProfiles');
  assert.equal(assembled(h.events.filter(event => event.type === 'profilesUpdated'), 'profiles').length, 50);
  assert.equal(h.rejectedEvents.length, 0);
});

test('Freitext fremder Anzeigen wird nie als HTML interpretiert', () => {
  const nodes = [];
  function element() {
    const node = { children: [], textContent: '', appendChild(child) { this.children.push(child); } };
    Object.defineProperty(node, 'innerHTML', { set(value) { assert.equal(value, '', 'Dynamisches HTML statt Text'); this.children = []; } });
    nodes.push(node); return node;
  }
  const window = {};
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'project/src/client/app/only-men-discover-renderer.js'), 'utf8'), { window });
  const payload = '<img src=x onerror=alert(1)>';
  window.OnlyMenDiscover.createRenderer({ createElement: element }, {}).render(element(), [{ userId: 1, displayName: payload, about: payload, tags: [payload] }]);
  assert.equal(nodes.filter(node => node.textContent === payload).length, 3);
});
