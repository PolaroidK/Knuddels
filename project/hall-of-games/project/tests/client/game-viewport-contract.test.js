const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { assertPageViewport, assertViewportStyles } = require('../support/game-viewport');

const client = path.resolve(__dirname, '..', '..', 'src', 'client');
const games = fs.readdirSync(path.join(client, 'games')).filter((name) => fs.existsSync(path.join(client, 'games', name, 'index.html')));

test('jeder Spiel-Einstieg verwendet den mobilen Viewport-Rahmen', () => {
  games.forEach((game) => {
    const html = fs.readFileSync(path.join(client, 'games', game, 'index.html'), 'utf8');
    assertPageViewport(path.join(client, 'games', game, 'index.html'), html);
  });
});

test('das Fundament misst VisualViewport mit belastbarem Fallback ohne einen zweiten Popup-Schließen-Button', () => {
  const metrics = fs.readFileSync(path.join(client, 'app', 'gameViewportMetrics.js'), 'utf8');
  const frameScript = fs.readFileSync(path.join(client, 'app', 'gameFrame.js'), 'utf8');
  const frame = fs.readFileSync(path.join(client, 'styles', 'game-frame.css'), 'utf8');
  assert.match(metrics, /window\.visualViewport/);
  assert.match(metrics, /window\.innerWidth/);
  assert.match(metrics, /window\.innerHeight/);
  assert.match(metrics, /orientationchange/);
  assert.doesNotMatch(frameScript, /hog-game-close|data-hog-close|hog:close-game/);
  assert.doesNotMatch(frame, /hog-game-close/);
});

test('Spielstyles verwenden 100vh nur als Fallback der tatsächlich gemessenen Viewporthöhe', () => {
  function styles(directory) {
    return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? styles(path.join(directory, entry.name)) : entry.name.endsWith('.css') ? [path.join(directory, entry.name)] : []);
  }
  styles(path.join(client, 'games')).forEach((file) => assertViewportStyles(fs.readFileSync(file, 'utf8'), file));
});

test('erkennt fehlende Höhenmessung, entfernte Rahmenbindung und eine wieder starre Viewporthöhe', () => {
  const page = path.join(client, 'games/four-knuddel/index.html'), html = fs.readFileSync(page, 'utf8');
  const read = (file) => fs.readFileSync(file, 'utf8');
  assert.throws(() => assertPageViewport(page, html.replace(/<script[^>]+gameViewportMetrics\.js[^>]*><\/script>/, '')), /Viewport-Vertrag fehlt/);
  assert.throws(() => assertPageViewport(page, html, (file) => read(file).replace("root.style.setProperty('--hog-view-height', value(height));", '')), /Viewport-Höhe fehlt/);
  assert.throws(() => assertPageViewport(page, html, (file) => read(file).replace("frame.classList.add('hog-game-frame');", '')), /Rahmen wird nicht installiert/);
  assert.throws(() => assertPageViewport(page, html, (file) => read(file).replace('block-size:var(--hog-view-height)!important', 'block-size:100vh!important')), /Rahmenhöhe ignoriert/);
  const css = read(path.join(client, 'games/four-knuddel/styles/four-knuddel.css'));
  assertViewportStyles(css);
  assert.throws(() => assertViewportStyles(css.replace('var(--hog-view-height,100vh)', '100vh')), /gemessenen Viewport reagieren|Browserleisten/);
});

test('Knuddelmerkmale richtet sein Brett an der gemeinsamen Viewporthöhe aus', () => {
  const style = fs.readFileSync(path.join(client, 'games', 'knuddelmerkmale', 'styles', 'knuddelmerkmale.css'), 'utf8');
  assert.match(style, /var\(--hog-view-height,100dvh\)/);
});
