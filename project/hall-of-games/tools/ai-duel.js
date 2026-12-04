#!/usr/bin/env node
// Dünner CLI-Einstieg für reproduzierbare KI-Duelle.
'use strict';

const adapters = require('./ai-duel/ai-duel-adapters');
const random = require('./ai-duel/ai-duel-random');
const runner = require('./ai-duel/ai-duel-runner');
const report = require('./ai-duel/ai-duel-report');

function usage() { console.error('Aufruf: node tools/ai-duel.js <spiel> <stufe-a> <stufe-b> <anzahl> [seed] [--time-scale=<faktor>] [--min-score=<wert>]\nVerfügbar: ' + adapters.ids().join(', ')); }
function option(args, name, fallback) { const value = args.find((entry) => entry.indexOf(name + '=') === 0); return value ? Number(value.slice(name.length + 1)) : fallback; }

const args = process.argv.slice(2), game = args[0], levelA = args[1], levelB = args[2], games = Number(args[3]), seed = args[4] && args[4].indexOf('--') !== 0 ? Number(args[4]) : 1, timeScale = option(args, '--time-scale', 1), minScore = option(args, '--min-score', null), adapter = adapters.find(game);
if (!adapter || !levelA || !levelB || !Number.isInteger(games) || games < 1 || !(timeScale > 0)) { usage(); process.exitCode = 1; }
else {
  if (adapter.kind === 'solver') {
    const result = adapter.measure(levelA, levelB, games, { seed, timeScale, randomFactory: random.create });
    console.log(adapter.title + ' (' + games + ' Partien)\n' + levelA + ': Ø ' + result.a.attempts.toFixed(2) + ' Versuche, ' + (result.a.solved * 100).toFixed(1) + '% geknackt\n' + levelB + ': Ø ' + result.b.attempts.toFixed(2) + ' Versuche, ' + (result.b.solved * 100).toFixed(1) + '% geknackt\nSeed: ' + seed + ' | Zeitfaktor: ' + timeScale);
  } else {
    const result = report.create(runner.run(adapter, levelA, levelB, games, { seed, timeScale, randomFactory: random.create }), { seed, timeScale });
    console.log(report.format(result, { title: adapter.title, a: levelA, b: levelB }));
    if ((minScore !== null && result.confidence.score < minScore) || result.confidence.low <= 0.5) { process.exitCode = 2; }
  }
}
