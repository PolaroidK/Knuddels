// Führt Adapter durch, misst Entscheidungen und wechselt die Startplätze ab.
'use strict';

function now() { return process.hrtime.bigint(); }
function elapsed(start) { return Number(process.hrtime.bigint() - start) / 1000000; }

function run(adapter, levelA, levelB, games, options) {
  const rounds = [];
  for (let index = 0; index < games; index += 1) {
    const random = options.randomFactory(options.seed + index), result = adapter.play({ levelA, levelB, firstA: index % 2 === 0, random, timeScale: options.timeScale, now, elapsed });
    if (!result || ![0, 0.5, 1].includes(result.scoreA)) { throw new Error(adapter.id + ' lieferte kein gültiges Duellergebnis.'); }
    rounds.push(result);
  }
  return rounds;
}

module.exports = { run };
