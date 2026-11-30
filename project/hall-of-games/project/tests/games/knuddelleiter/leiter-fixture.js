const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(__dirname, '../../../src/backend');
function setup(count = 2) {
  const timers = [], messages = [], context = { HOG: { core: { computerTurns: { thinkDelay: () => 0 } }, game: {}, ui: {} }, Math: Object.create(Math),
    setTimeout(work, delay) { const timer = { work, delay, unref() {} }; timers.push(timer); return timer; }, clearTimeout(timer) { if (timer) timer.cancelled = true; } };
  context.Math.random = () => .5;
  for (const file of ['games/knuddelleiter/ui/HogKnuddelleiterGuide.js', 'core/HogPlayerColours.js', 'core/HogRandom.js', 'core/HogDice.js', 'core/HogStateSync.js', 'core/HogSessionPublisher.js',
    ...['KnuddelleiterBoard', 'KnuddelleiterSnapshot', 'KnuddelleiterMatch', 'KnuddelleiterComputer'].map(name => 'games/knuddelleiter/domain/' + name + '.js'), 'games/knuddelleiter/ui/HogKnuddelleiterEvents.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
  }
  const board = context.HOG.game.createKnuddelleiterBoard(), match = context.HOG.game.createKnuddelleiterMatch(board);
  const players = Array.from({ length: count }, (_, i) => ({ id: '9876543210-leiter-' + i, nick: 'Langer Leiterspielername ' + i, colour: ['red', 'yellow', 'blue', 'green'][i] }));
  return { context, board, match, players, timers, messages };
}
module.exports = { setup, plain: value => JSON.parse(JSON.stringify(value)) };
