// Berechnet die vergleichbaren Kennzahlen eines KI-Duells.
'use strict';

function confidence(scores) {
  const count = scores.length;
  const average = scores.reduce((sum, score) => sum + score, 0) / count;
  const variance = count > 1 ? scores.reduce((sum, score) => sum + Math.pow(score - average, 2), 0) / (count - 1) : 0;
  const margin = 1.96 * Math.sqrt(variance / count);
  return { score: average, low: Math.max(0, average - margin), high: Math.min(1, average + margin) };
}

function create(rounds, options) {
  const scores = rounds.map((round) => round.scoreA), winsA = scores.filter((score) => score === 1).length, winsB = scores.filter((score) => score === 0).length, draws = scores.filter((score) => score === 0.5).length;
  return { games: rounds.length, winsA, winsB, draws, confidence: confidence(scores), averagePointsA: rounds.reduce((sum, round) => sum + (Number.isFinite(round.pointsA) ? round.pointsA : round.scoreA), 0) / rounds.length, averagePointsB: rounds.reduce((sum, round) => sum + (Number.isFinite(round.pointsB) ? round.pointsB : 1 - round.scoreA), 0) / rounds.length, averageMsA: rounds.reduce((sum, round) => sum + round.msA, 0) / rounds.length, averageMsB: rounds.reduce((sum, round) => sum + round.msB, 0) / rounds.length, seed: options.seed, timeScale: options.timeScale };
}

function format(report, labels) {
  const ci = report.confidence;
  return [labels.title + ': ' + labels.a + ' gegen ' + labels.b + ' (' + report.games + ' Partien)', 'Siege ' + labels.a + ': ' + report.winsA + ' | Siege ' + labels.b + ': ' + report.winsB + ' | Remis: ' + report.draws, 'Punktquote ' + labels.a + ': ' + ci.score.toFixed(3) + ' (95-%-KI ' + ci.low.toFixed(3) + '–' + ci.high.toFixed(3) + ')', 'Ø Punkte: ' + labels.a + ' ' + report.averagePointsA.toFixed(3) + ' | ' + labels.b + ' ' + report.averagePointsB.toFixed(3), 'Ø Zugzeit: ' + labels.a + ' ' + report.averageMsA.toFixed(2) + ' ms | ' + labels.b + ' ' + report.averageMsB.toFixed(2) + ' ms', 'Seed: ' + report.seed + ' | Zeitfaktor: ' + report.timeScale].join('\n');
}

module.exports = { create, format };
