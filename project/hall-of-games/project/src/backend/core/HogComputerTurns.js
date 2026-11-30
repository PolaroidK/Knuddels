// Plant sichere Computerzüge mit einem einheitlichen Abbruch- und Fehlerpfad.
HOG.core.computerTurns = (function () {
  // Eine KI braucht eine sichtbare Denkphase; kurze Technikpausen wirken nicht wie ein Spielzug.
  var PACING_MS = { think: 1600, action: 1000, roll: 5000, aim: 2500 };
  function delayFor(phase) { return PACING_MS[phase] || PACING_MS.think; }
  function thinkDelay() { return delayFor('think'); }
  function createDriver(options) {
    var timers = {};
    function cancel(game) { if (game && timers[game.id]) { clearTimeout(timers[game.id]); delete timers[game.id]; } }
    function run(game, context) { var stamp = game && game.id + ':' + game.turn, fallback;
      cancel(game); if (!game || !options.isComputerTurn(game)) { return; }
      timers[game.id] = setTimeout(function () { var result;
        if (!game || game.phase === 'finished' || !options.isComputerTurn(game) || stamp !== game.id + ':' + game.turn) { return; }
        fallback = options.fallbackMove && options.fallbackMove(game);
        if ((fallback === undefined || fallback === null) && options.legalMoves) { fallback = (options.legalMoves(game) || [])[0]; }
        try { result = options.chooseMove(options.viewFor ? options.viewFor(game) : game, context || {}); }
        catch (error) { if (options.onError) { options.onError(error, game); } result = fallback; }
        function apply(move) { if (!game || game.phase === 'finished' || stamp !== game.id + ':' + game.turn) { return; } try { options.applyMove(game, move === undefined || move === null ? fallback : move); } catch (error) { if (options.onError) { options.onError(error, game); } if (fallback !== undefined && fallback !== move) { try { options.applyMove(game, fallback); } catch (fallbackError) { if (options.onError) { options.onError(fallbackError, game); } } } } }
        if (result && typeof result.then === 'function') { result.then(apply, function (error) { if (options.onError) { options.onError(error, game); } apply(fallback); }); }
        else { apply(result); }
      }, thinkDelay() + Math.max(0, Number(options.animationMs) || 0));
      if (timers[game.id].unref) { timers[game.id].unref(); }
    }
    return { schedule: run, cancel: cancel };
  }
  function fillSeats(humans, targetCount, namePool, level) { var result = (humans || []).slice(), names = namePool || ['Mika', 'Nora', 'Taro', 'Lumi']; while (result.length < targetCount) { var seat = result.length; result.push({ id: 'computer-seat-' + seat, nick: names[seat % names.length] + ' (KI)', computer: true, level: level || 'Mittel', seat: seat }); } return result; }
  return { createDriver: createDriver, fillSeats: fillSeats, delayFor: delayFor, thinkDelay: thinkDelay };
}());
