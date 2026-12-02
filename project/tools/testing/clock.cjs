'use strict';
// Steuerbare Uhr für Tests: feste Startzeit, Date-Ersatz und Timer, die nur über advance(ms) ablaufen.
// So prüfen Tests Fristen und Intervalle ohne echte Wartezeit.

function createClock({ now = Date.parse('2026-01-01T12:00:00Z'), maxSteps = 10000 } = {}) {
  if (!Number.isFinite(now)) throw new Error('Startzeit muss eine Zahl in Millisekunden sein.');
  let current = now, sequence = 0;
  const timers = new Map();
  const schedule = (callback, delay, args, repeat) => {
    if (typeof callback !== 'function') throw new Error('Timer benötigt eine Funktion.');
    const period = Math.max(0, Number(delay) || 0), id = ++sequence;
    timers.set(id, { callback, args, at: current + period, period: repeat ? Math.max(1, period) : 0, order: id });
    return id;
  };
  const clear = id => { timers.delete(id); };

  class ClockDate extends Date {
    constructor(...args) { super(...(args.length ? args : [current])); }
    static now() { return current; }
  }

  // Führt alle bis zum Ziel fälligen Timer in zeitlicher Reihenfolge aus; die Uhr steht dabei jeweils auf ihrer Fälligkeit.
  function advance(milliseconds) {
    if (!Number.isFinite(milliseconds) || milliseconds < 0) throw new Error('Zeitsprung muss eine nicht negative Zahl sein.');
    const target = current + milliseconds;
    for (let steps = 0; ; steps++) {
      let next = null;
      for (const [id, timer] of timers) {
        if (timer.at <= target && (!next || timer.at < next[1].at || (timer.at === next[1].at && timer.order < next[1].order))) next = [id, timer];
      }
      if (!next) break;
      if (steps >= maxSteps) throw new Error(`Mehr als ${maxSteps} Timeraufrufe in einem Zeitsprung.`);
      const [id, timer] = next;
      current = timer.at;
      if (timer.period) { timer.at += timer.period; timer.order = ++sequence; } else timers.delete(id);
      timer.callback(...timer.args);
    }
    current = target;
    return current;
  }

  return {
    now: () => current,
    Date: ClockDate,
    setTimeout: (callback, delay, ...args) => schedule(callback, delay, args, false),
    setInterval: (callback, delay, ...args) => schedule(callback, delay, args, true),
    clearTimeout: clear,
    clearInterval: clear,
    advance,
    pending: () => timers.size,
  };
}

module.exports = { createClock };
