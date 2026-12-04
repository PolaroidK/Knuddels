// Misst ausschließlich öffentlich begründete Rateversuche der Knuddelcode-KI.
'use strict';

const loader = require('../domain-loader');

function runLevel(level, games, random) {
  const context = loader.create(random, ['core/HogAiLevels.js', 'games/knuddelcode/domain/KnuddelcodeRules.js', 'games/knuddelcode/domain/KnuddelcodeComputer.js']), rules = context.HOG.game.createKnuddelcodeRules(), computer = context.HOG.game.createKnuddelcodeComputer(rules);
  let attempts = 0, solved = 0;
  for (let index = 0; index < games; index += 1) {
    const secret = computer.chooseSecret(level), history = [];
    while (history.length < rules.maxAttempts) {
      const code = computer.chooseGuess(history, level), feedback = rules.feedback(secret, code);
      history.push({ code: code, feedback: feedback });
      if (feedback.exact === rules.codeLength) { solved += 1; break; }
    }
    attempts += history.length;
  }
  return { attempts: attempts / games, solved: solved / games };
}

module.exports = {
  id: 'knuddelcode', title: 'Knuddelcode – KI knackt Zufallscode', kind: 'solver',
  measure: function (levelA, levelB, games, options) { return { a: runLevel(levelA, games, options.randomFactory(options.seed)), b: runLevel(levelB, games, options.randomFactory(options.seed + 100000)) }; }
};
