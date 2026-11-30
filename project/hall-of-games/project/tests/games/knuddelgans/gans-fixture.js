const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(__dirname, '../../../src/backend');
function setup(count = 2) {
  const timers = [], messages = [], context = { HOG: { core: { computerTurns: { thinkDelay: () => 0 } }, game: {}, ui: {} }, Math: Object.create(Math),
    setTimeout(work, delay) { const timer = { work, delay, unref() {} }; timers.push(timer); return timer; }, clearTimeout(timer) { if (timer) timer.cancelled = true; } };
  context.Math.random = () => .2;
  for (const file of ['core/HogPlayerColours.js', 'core/HogRandom.js', 'core/HogDice.js', 'core/HogStateSync.js', 'core/HogSessionPublisher.js',
    ...['KnuddelgansRules', 'KnuddelgansSnapshot', 'KnuddelgansTurns', 'KnuddelgansMoves', 'KnuddelgansMatch', 'KnuddelgansComputer'].map(name => 'games/knuddelgans/domain/' + name + '.js'), 'games/knuddelgans/ui/HogKnuddelgansEvents.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
  }
  const rules = context.HOG.game.createKnuddelgansRules(), match = context.HOG.game.createKnuddelgansMatch(rules);
  const players = Array.from({ length: count }, (_, i) => ({ id: '9876543210-gans-' + i, nick: 'Langer Gänsespielername ' + i, colour: ['red', 'yellow', 'blue', 'green'][i] }));
  return { context, rules, match, players, timers, messages };
}
module.exports = { setup, plain: value => JSON.parse(JSON.stringify(value)) };
