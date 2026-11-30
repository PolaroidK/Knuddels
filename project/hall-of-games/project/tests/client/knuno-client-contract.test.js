const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.join(__dirname, '../../src/client/games/knuno');

test('loads the common theme, victory effect and Knuno transport', () => {
  const page = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(page, /\.\.\/\.\.\/app\/channel-theme\.js/);
  assert.match(page, /\.\.\/\.\.\/app\/hog-victory\.js/);
  assert.match(page, /app\/knuno-transport\.js/);
  assert.match(page, /app\/knuno-game\.js/);
  assert.match(page, /class="play-table"/);
});

test('keeps the server contract for Knuddel, catch and colour choices', () => {
  const page = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const client = fs.readFileSync(path.join(root, 'app/knuno-game.js'), 'utf8');
  const information = fs.readFileSync(path.join(root, 'app/knuno-information.js'), 'utf8');
  const transport = fs.readFileSync(path.join(root, 'app/knuno-transport.js'), 'utf8');
  assert.match(client, /protectedUntil/);
  assert.match(information, /pendingDraw/);
  assert.ok(page.indexOf('app/knuno-information.js') < page.indexOf('app/knuno-game.js'));
  assert.match(client, /send\('catchMiss'\)/);
  assert.match(client, /function setCallBadge\(id, called, fresh\)/);
  assert.match(client, /next\.player\.called/);
  assert.match(client, /next\.opponent\.called/);
  assert.match(page, /id="you-call"[^>]*>Knuddel!/);
  assert.match(page, /id="opponent-call"[^>]*>Knuddel!/);
  assert.match(client, /Partie wird aufgegeben/);
  assert.match(client, /HogVictory\.playForWinner/);
  assert.match(client, /function face\(element, entry\)/);
  assert.match(client, /card-number/);
  assert.match(transport, /HogClientTransport\.scope\('hog:knuno'\)/);
  assert.match(transport, /wire\.send\('play'/);
  assert.match(transport, /wire\.send\('call'/);
  assert.match(transport, /wire\.send\('catch'/);
});

test('keeps hand and footer grid areas stable when colour choice is hidden', () => {
  const styles = fs.readFileSync(path.join(root, 'styles/knuno.css'), 'utf8');
  const responsive = fs.readFileSync(path.join(root, 'styles/knuno-responsive.css'), 'utf8');
  const callStyles = fs.readFileSync(path.join(root, 'styles/knuno-call.css'), 'utf8');
  assert.match(styles, /grid-template:"header" auto "head" auto "opponents" auto "table" minmax\(162px,210px\) "colours" auto "hand" minmax\(158px,1fr\) "footer" 52px/);
  assert.match(styles, /#colours\{grid-area:colours\}#hand\{grid-area:hand\}footer\{grid-area:footer\}/);
  assert.match(styles, /#hand\{[^}]*overflow-x:auto;overflow-y:hidden;padding:20px 13px 10px/);
  assert.match(callStyles, /\.knuddel-call\{[^}]*border-radius:999px/);
  assert.match(callStyles, /@keyframes knuddel-call/);
  assert.match(responsive, /#game\{grid-template:"header" 44px "opponents" auto "hint" auto/);
  assert.match(responsive, /#colours\{position:fixed;inset:0/);
  assert.match(responsive, /"table hand" minmax\(0,1fr\)/);
});
