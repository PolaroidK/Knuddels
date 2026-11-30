const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../../../src/backend');
const domain = 'games/knuddel-aergere-dich-nicht/domain/';
function setup(count = 2, options = {}) {
  let seed = options.seed || 1753;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const timers = [], context = { HOG: { core: { computerTurns: { thinkDelay: () => 0 } }, game: {}, ui: {} }, Math: Object.create(Math), setTimeout(work, delay) { const timer = { work, delay, unref() {} }; timers.push(timer); return timer; }, clearTimeout(timer) { if (timer) timer.cancelled = true; } };
  context.Math.random = random;
  const files = ['core/HogPlayerColours.js', 'core/HogRandom.js', 'core/HogAiLevels.js', 'core/HogDice.js', 'core/HogStateSync.js', 'core/HogSessionPublisher.js', ...['Board', 'Placements', 'EventLog', 'Snapshot', 'MatchIndex', 'Match', 'Computer'].map(name => domain + 'KnuddelAergereDichNicht' + name + '.js'), 'games/knuddel-aergere-dich-nicht/ui/HogKnuddelAergereDichNichtEvents.js'];
  for (const file of files) vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
  context.HOG.core.random = context.HOG.core.createRandom(random);
  const match = context.HOG.game.createKnuddelAergereDichNichtMatch(random), computer = context.HOG.game.createKnuddelAergereDichNichtComputer();
  const players = Array.from({ length: count }, (_, i) => ({ id: '9876543210-lange-partiekennung-' + i, nick: 'LangerKnuddelTestnickname-' + i, colour: ['red', 'yellow', 'blue', 'green'][i], computer: i > 0, level: ['easy', 'medium', 'hard'][i % 3] }));
  return { context, match, computer, players, timers, random };
}
function plain(value) { return JSON.parse(JSON.stringify(value)); }
module.exports = { setup, plain };
