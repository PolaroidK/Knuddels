const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parsePage } = require('../support/client-dom');

test('gleicht den transparenten PNG-Rand proportional an den tatsächlichen Kollisionsdurchmesser an', () => {
  const document = parsePage('<div id="table"></div>'), context = { document, window: { HogPoolBallAssetPath: () => '/ball.png' } };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../src/client/app/pool/pool-ball-renderer.js'), 'utf8'), context);
  const geometry = { radius: .03286125, image: { scale: .0025, width: 1199 } };
  const renderer = context.window.HogPoolBallRenderer.create(document.getElementById('table'), geometry, () => {});
  for (const [id, measuredDiameter] of [['cue', 249], [15, 242], ['red-1', 251]]) {
    const ball = { id }; renderer.add(ball);
    const imagePercent = parseFloat(ball.node.style.getPropertyValue('--pool-ball-size'));
    const visiblePixels = imagePercent / 100 * geometry.image.width * measuredDiameter / 288;
    assert.ok(Math.abs(visiblePixels * geometry.image.scale - geometry.radius * 2) < 1e-9);
    assert.equal(ball.node.style.height, undefined, 'Beide Bildachsen werden gemeinsam über die proportionale Breite skaliert');
  }
});

test('rendert Billardkugeln als ruhige PNGs ohne CSS-Kugeloberfläche', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'client', 'styles', 'pool', 'pool-table.css'), 'utf8');
  assert.match(source, /\.pool-ball\{z-index:3;display:block;width:var\(--pool-ball-size\);/);
  const layout = fs.readFileSync(path.resolve(__dirname, '../../src/client/styles/pool/pool-controls.css'), 'utf8');
  assert.match(layout, /\.pool-pocket-ball\{display:block;flex:none;width:14px;height:14px;object-fit:contain/);
  assert.match(source, /\.pool-ball\.sinking\{opacity:0/);
  assert.doesNotMatch(source, /radial-gradient[^}]*pool-ball|rotate\(var\(--spin\)\)/);
});
