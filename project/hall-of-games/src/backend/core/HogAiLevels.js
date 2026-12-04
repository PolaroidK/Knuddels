// Vereinheitlicht die KI-Stufen, ohne einzelne Spiele an eine Lobbydarstellung zu binden.
HOG.core.aiLevels = (function () {
  var profiles = {
    beginner: { mistakeRate: 0.55, depth: [1, 1], timeBudgetMs: 40, memory: 0, iterations: 20 },
    easy: { mistakeRate: 0.3, depth: [1, 2], timeBudgetMs: 100, memory: 16, iterations: 60 },
    medium: { mistakeRate: 0.1, depth: [3, 4], timeBudgetMs: 250, memory: 64, iterations: 400 },
    strong: { mistakeRate: 0.02, depth: [5, 6], timeBudgetMs: 350, memory: 256, iterations: 900 },
    master: { mistakeRate: 0, depth: [6, 8], timeBudgetMs: 400, memory: 1024, iterations: 1500 }
  };
  var aliases = { 'Anfänger': 'beginner', beginner: 'beginner', Leicht: 'easy', easy: 'easy', Mittel: 'medium', medium: 'medium', Stark: 'strong', strong: 'strong', Meister: 'master', master: 'master', Schwer: 'hard', hard: 'hard' };
  var labels = { beginner: 'Anfänger', easy: 'Leicht', medium: 'Mittel', strong: 'Stark', master: 'Meister', hard: 'Schwer' };
  function normalize(value) { return aliases[value] || 'medium'; }
  function profile(value) {
    var selected = profiles[normalize(value) === 'hard' ? 'master' : normalize(value)];
    return { mistakeRate: selected.mistakeRate, depth: selected.depth.slice(), timeBudgetMs: selected.timeBudgetMs, memory: selected.memory, iterations: selected.iterations };
  }
  function label(value) { return labels[normalize(value)]; }
  function option(settings) {
    var configuration = settings || {}, values = (configuration.values || ['easy', 'medium', 'hard']).slice(), optionLabels = {}, result;
    values.forEach(function (value) { optionLabels[value] = label(value); });
    result = { id: configuration.id || 'level', label: configuration.label || 'Schwierigkeit', values: values, labels: optionLabels, default: configuration.default || 'medium' };
    if (configuration.rule) { result.rule = true; }
    return result;
  }
  return { normalize: normalize, profile: profile, label: label, option: option };
}());
