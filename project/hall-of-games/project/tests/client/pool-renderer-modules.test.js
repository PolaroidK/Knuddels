const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

function pngDimensions(file) {
  const image = fs.readFileSync(file);
  return { width: image.readUInt32BE(16), height: image.readUInt32BE(20) };
}

test('trennt Tisch, Queue, Kugeln und Tischanzeigen in eigene Billard-Module', () => {
  const root = path.resolve(__dirname, '..', '..', 'src', 'client');
  const html = fs.readFileSync(path.join(root, 'games', 'billiard', 'index.html'), 'utf8');
  const snookerHtml = fs.readFileSync(path.join(root, 'games', 'snooker', 'index.html'), 'utf8');
  ['pool-ball-renderer.js', 'pool-cue-renderer.js', 'pool-power-meter.js', 'pool-pocket-tray.js', 'pool-pocket-target.js', 'pool-shot-report.js'].forEach((file) => {
    assert.ok(fs.existsSync(path.join(root, 'app', 'pool', file)));
    assert.match(html, new RegExp('app/pool/' + file));
  });
  const renderer = fs.readFileSync(path.join(root, 'app', 'pool', 'pool-ball-renderer.js'), 'utf8');
  const cueRenderer = fs.readFileSync(path.join(root, 'app', 'pool', 'pool-cue-renderer.js'), 'utf8');
  const styles = fs.readFileSync(path.join(root, 'styles', 'pool', 'pool-table.css'), 'utf8');
  assert.match(renderer, /node\.dataset\.ball = ball\.id/); assert.match(renderer, /createElement\('img'\)/); assert.match(renderer, /id === 'cue'/); assert.match(renderer, /HogPoolBallAssetPath/); assert.match(renderer, /'v4'/); assert.match(renderer, /function preload\(\)/); assert.doesNotMatch(renderer, /createElementNS|<svg|--spin|innerHTML|HogPoolBallAssetId/);
  assert.match(styles, /\.pool-ball\{z-index:3;display:block;width:var\(--pool-ball-size\);/); assert.match(styles, /image-rendering:auto/); assert.doesNotMatch(styles, /pool-ball\[data-ball=|rotate\(var\(--spin\)\)/);
  assert.doesNotMatch(html, /styles\/pool-ball-surface\.css/); assert.equal(fs.existsSync(path.join(root, 'styles', 'pool', 'pool-ball-surface.css')), false);
  assert.match(cueRenderer, /HogPoolAimRenderer\.create/); assert.match(cueRenderer, /preview\.render\(cue, aim, hidden, balls\)/);
  const shell = fs.readFileSync(path.join(root, 'app', 'pool', 'game-shell.js'), 'utf8');
  const computerShot = fs.readFileSync(path.join(root, 'app', 'pool', 'pool-computer-shot.js'), 'utf8');
  assert.match(html, /<div class="table-hud"[\s\S]*?<div class="table-row">[\s\S]*?<div class="table-stage"><div id="pool-table"/);
  assert.match(html, /app\/pool\/pool-computer-shot\.js/);
  assert.match(computerShot, /function start\(shot\)/); assert.match(computerShot, /if \(shot\.board\) \{ table\.loadBoard\(shot\.board, true\); \}/); assert.match(computerShot, /table\.previewShot\(shot\)/); assert.match(computerShot, /startPending: function \(\)/);
  assert.match(shell, /if \(table\.isRolling\(\) \|\| feedback\.isActive\(\)\) \{ computerShot\.queue\(shot\); return; \}/); assert.match(shell, /computerShot\.start\(shot\)/); assert.match(shell, /computerShot\.startPending\(\)/);
  assert.match(shell, /if \(shot\.board\) \{ table\.loadBoard\(shot\.board, true\); \}/);
  assert.match(shell, /HogMatchTransport\.finishComputerShot\(shotId, outcome\)/);
  assert.match(shell, /HogMatchTransport\.finishShot\(shotId, outcome\)/);
  assert.match(shell, /computerShot\.startPending\(\)/);
  assert.match(shell, /data\.clientShotId = 'client-' \+ nextClientShotId\+\+/);
  const table = fs.readFileSync(path.join(root, 'app', 'pool', 'pool-table.js'), 'utf8');
  assert.match(table, /shotReport = window\.HogPoolShotReport\.create\(\)/); assert.match(table, /function accept\(data\)/); assert.match(table, /function cancel\(\)/); assert.match(table, /tolerance = \.0005/);
  ['cue'].concat(Array.from({ length: 15 }, (_, id) => id + 1)).forEach((id) => {
    const asset = path.join(root, 'assets', 'pool', 'balls', 'pool-ball-' + id + '-v4.png');
    assert.deepEqual(pngDimensions(asset), { width: 288, height: 288 });
  });
  ['red', 'yellow', 'green', 'brown', 'blue', 'pink', 'black'].forEach((color) => {
    const asset = path.join(root, 'assets', 'pool', 'snooker-balls', 'snooker-ball-' + color + '-v1.png');
    assert.deepEqual(pngDimensions(asset), { width: 288, height: 288 });
  });
  assert.match(snookerHtml, /HogPoolBallAssetPath/); assert.match(snookerHtml, /snooker-ball-' \+ name \+ '-v1\.png/); assert.doesNotMatch(snookerHtml, /HogPoolBallAssetId|yellow: 1|black: 8/);
});
