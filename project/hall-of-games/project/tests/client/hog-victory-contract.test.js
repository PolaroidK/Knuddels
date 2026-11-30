const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { assertFourKnuddelResult } = require('../support/four-knuddel-result');
const { assertKnuffelnResult } = require('../support/knuffeln-result');

const games = ['billiard', 'four-knuddel', 'knuddelmory', 'knuddelcode', 'knuddelkaestchen', 'knuddelmuehle', 'knuffeln', 'knuno', 'knack'];
const client = path.join(__dirname, '../../src/client');
const modules = ['hog-victory-overlay.js', 'hog-victory-particles.js', 'hog-victory-timeline.js', 'hog-victory-sound.js', 'hog-victory-fireworks.js', 'hog-victory.js'];

test('verwendet den gemeinsamen Siegvertrag oder prüft die bestehende eigene Ergebnisszene direkt', () => {
  games.forEach((game) => {
    const page = fs.readFileSync(path.join(client, 'games', game, 'index.html'), 'utf8');
    if (game === 'four-knuddel') {
      assertFourKnuddelResult(page, fs.readFileSync(path.join(client, 'games/four-knuddel/app/four-knuddel-game.js'), 'utf8'));
      return;
    }
    if (game === 'knuffeln') {
      assertKnuffelnResult(page, fs.readFileSync(path.join(client, 'games/knuffeln/app/knuffeln-game.js'), 'utf8'), fs.readFileSync(path.join(client, 'games/knuffeln/app/knuffeln-scorecards.js'), 'utf8'));
      return;
    }
    modules.forEach((module) => assert.match(page, new RegExp('../../app/' + module.replace('.', '\\.')), game + ': ' + module));
  });
});

test('erkennt doppelte Ergebnisse und fehlende Abschlusssperren in der 4-Knuddel-Ergebnisszene', () => {
  const html = fs.readFileSync(path.join(client, 'games/four-knuddel/index.html'), 'utf8');
  const source = fs.readFileSync(path.join(client, 'games/four-knuddel/app/four-knuddel-game.js'), 'utf8');
  assert.throws(() => assertFourKnuddelResult(html, source.replace("element('match-status').textContent = ''; element('match-status').hidden = true", "element('match-status').textContent = next.notice; element('match-status').hidden = false")), /Ergebnis darf nicht doppelt/);
  assert.throws(() => assertFourKnuddelResult(html, source.replace("element('result-card').hidden = state.phase !== 'finished' || animationBusy", "element('result-card').hidden = true")), /Ergebnis muss sichtbar/);
  assert.throws(() => assertFourKnuddelResult(html, source.replace("element('turn-badge').hidden = state.phase === 'finished'", "element('turn-badge').hidden = false")), /turn-badge/);
  assert.throws(() => assertFourKnuddelResult(html, source.replace("element('result-message').textContent =", "if (next.phase === 'finished') { HogVictoryFireworks.play(); } element('result-message').textContent =")), /zweiten Finale-Pfad/);
});

test('erkennt doppelte oder versteckte Ergebnisse auch im bestehenden Knuffeln-Abschluss', () => {
  const html = fs.readFileSync(path.join(client, 'games/knuffeln/index.html'), 'utf8');
  const source = fs.readFileSync(path.join(client, 'games/knuffeln/app/knuffeln-game.js'), 'utf8');
  const scorecards = fs.readFileSync(path.join(client, 'games/knuffeln/app/knuffeln-scorecards.js'), 'utf8');
  assert.throws(() => assertKnuffelnResult(html, source.replace("if (!state || state.phase === 'finished') { return ''; }", "if (state && state.phase === 'finished') { return finishText(state.ranking); } if (!state) { return ''; }"), scorecards), /Ergebnis darf nicht doppelt/);
  assert.throws(() => assertKnuffelnResult(html, source.replace("el('finish').hidden = next.phase !== 'finished'", "el('finish').hidden = true"), scorecards), /Ergebnis muss sichtbar/);
});

function assertSingleSharedFinale(source) {
  let plays = 0;
  const context = { HogVictoryFireworks: { play() { plays += 1; } } }; context.window = context;
  vm.runInNewContext(source, context);
  context.HogVictory.playForWinner({ id: 'match', phase: 'active', winner: 'you' });
  context.HogVictory.playForWinner({ id: 'lost', phase: 'finished', winner: 'opponent' });
  assert.equal(plays, 0);
  const won = { id: 'match', phase: 'finished', winner: 'you' };
  context.HogVictory.playForWinner(won); context.HogVictory.playForWinner(won);
  assert.equal(plays, 1, 'Gemeinsames Ergebnis darf nur einmal erscheinen.');
}

test('der gemeinsame Siegvertrag erkennt eine entfernte Sperre gegen doppelte Ergebnisse', () => {
  const source = fs.readFileSync(path.join(client, 'app/hog-victory.js'), 'utf8');
  assertSingleSharedFinale(source);
  assert.throws(() => assertSingleSharedFinale(source.replace('!played[key] && window.HogVictoryFireworks', 'window.HogVictoryFireworks')), /nur einmal/);
});

test('binds the shared game help instead of player commands into every game', () => {
  games.forEach((game) => {
    const page = fs.readFileSync(path.join(client, 'games', game, 'index.html'), 'utf8');
    assert.match(page, /data-game-help=/, game);
    assert.match(page, /\.\.\/\.\.\/app\/game-help\.js/, game);
    assert.match(page, /\.\.\/\.\.\/styles\/game-help\.css/, game);
    assert.doesNotMatch(page, /player-commands/, game);
  });
  const help = fs.readFileSync(path.join(client, 'app/game-help.js'), 'utf8');
  const styles = fs.readFileSync(path.join(client, 'styles/game-help.css'), 'utf8');
  assert.match(help, /button\.textContent = 'Regeln'/); assert.match(help, /rules = page\.rules/);
  assert.doesNotMatch(help, /knack:|var HELP|hog:player-help/); assert.match(styles, /hog-game-help-button/);
});

test('separates overlay, particles, choreography and sound while retaining the complete finale', () => {
  const overlay = fs.readFileSync(path.join(client, 'app/hog-victory-overlay.js'), 'utf8');
  const particles = fs.readFileSync(path.join(client, 'app/hog-victory-particles.js'), 'utf8');
  const timeline = fs.readFileSync(path.join(client, 'app/hog-victory-timeline.js'), 'utf8');
  const sound = fs.readFileSync(path.join(client, 'app/hog-victory-sound.js'), 'utf8');
  assert.match(overlay, /GEWONNEN!/); assert.match(particles, /confetti/); assert.match(particles, /rocket/); assert.match(particles, /burst/);
  assert.match(timeline, /heart/); assert.match(timeline, /star/); assert.match(sound, /options\.sound/);
  const victory = fs.readFileSync(path.join(client, 'app/hog-victory.js'), 'utf8');
  assert.match(victory, /playForWinner/);
  assert.match(victory, /playForSoloCompletion/);
  assert.doesNotMatch(victory, /nick \+ ' gewinnt'/);
  assert.doesNotMatch(victory, /MutationObserver/);
  assert.doesNotMatch(modules.map((module) => fs.readFileSync(path.join(client, 'app', module), 'utf8')).join('\n'), /reduced-motion|prefers-reduced-motion/i);
});

test('plays the leader finale only for an active, sole winner', () => {
  let plays = 0;
  const context = { HogVictoryFireworks: { play() { plays += 1; } } }; context.window = context;
  vm.runInNewContext(fs.readFileSync(path.join(client, 'app', 'hog-victory.js'), 'utf8'), context);
  context.HogVictory.playForLeader({ id: 'resigned-player', phase: 'finished', player: { id: 'me' }, ranking: [{ id: 'me', total: 0, resigned: true }, { id: 'computer', total: 0 }] });
  assert.equal(plays, 0);
  context.HogVictory.playForLeader({ id: 'sole-winner', phase: 'finished', player: { id: 'me' }, ranking: [{ id: 'me', total: 50 }, { id: 'computer', total: 20 }] });
  assert.equal(plays, 1);
});

test('passes the concrete win reason into the shared finale', () => {
  let options;
  const context = { HogVictoryFireworks: { play(value) { options = value; } } }; context.window = context;
  vm.runInNewContext(fs.readFileSync(path.join(client, 'app', 'hog-victory.js'), 'utf8'), context);
  context.HogVictory.playForWinner({ id: 'win-with-reason', phase: 'finished', winner: 'you', notice: 'Die letzte Karte wurde abgelegt.' }, { sound: true });
  assert.equal(options.sound, true);
  assert.equal(options.reason, 'Die letzte Karte wurde abgelegt.');
});
