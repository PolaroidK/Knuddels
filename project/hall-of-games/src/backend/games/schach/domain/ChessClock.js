// Verwaltet ausschließlich die konfigurierbaren Schachuhren einer Partie.
HOG.game.createChessClock = function () {
  var modes = { 'Ohne': null, '3+0': { base: 180000, increment: 0 }, '5+0': { base: 300000, increment: 0 }, '10+0': { base: 600000, increment: 0 }, '15+10': { base: 900000, increment: 10000 }, '30+0': { base: 1800000, increment: 0 } };
  function time(now) { return typeof now === 'number' ? now : Date.now(); }
  function start(game, now) { var mode = modes[game.timeMode] || null; game.clock = mode ? { white: mode.base, black: mode.base, increment: mode.increment, startedAt: time(now), running: game.state.turn } : null; }
  function remaining(game, colour, now) { var clock = game.clock, elapsed; if (!clock) { return null; } elapsed = clock.running === colour ? time(now) - clock.startedAt : 0; return Math.max(0, clock[colour === 'w' ? 'white' : 'black'] - elapsed); }
  function switchTurn(game, now) { var clock = game.clock, previous = game.state.turn === 'w' ? 'b' : 'w', key; if (!clock) { return; } key = previous === 'w' ? 'white' : 'black'; clock[key] = remaining(game, previous, now) + clock.increment; clock.running = game.state.turn; clock.startedAt = time(now); }
  function expired(game, now) { return game.clock && remaining(game, game.state.turn, now) <= 0; }
  return { modes: modes, start: start, remaining: remaining, switchTurn: switchTurn, expired: expired };
};
