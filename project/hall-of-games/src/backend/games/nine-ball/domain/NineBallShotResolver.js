// Wertet 9-Ball-Stöße aus: zuerst die niedrigste Kugel treffen, die Neun regelkonform lochen.
HOG.game.createNineBallShotResolver = function (state) {
  function applyBoard(game, shot) { shot.pocketed.forEach(function (ball) { game.onTable[ball] = false; }); game.board = shot.board; game.breakShot = false; }
  function foulReason(lowest, shot) {
    if (shot.scratch) { return 'Weiße versenkt'; }
    if (!shot.firstBall) { return 'keine Kugel getroffen'; }
    if (Number(shot.firstBall) !== Number(lowest)) { return 'niedrigste Kugel nicht zuerst getroffen'; }
    if (!shot.pocketed.length && !shot.railBalls.length) { return 'keine Kugel an der Bande'; }
    return '';
  }
  function finish(game, id, shot) {
    var rival = state.other(game, id), lowest = state.lowest(game), reason, foul, nine, kept;
    shot = shot || {}; shot.pocketed = shot.pocketed || []; shot.railBalls = shot.railBalls || [];
    reason = foulReason(lowest, shot); foul = !!reason; nine = shot.pocketed.indexOf(9) !== -1;
    applyBoard(game, shot);
    if (nine && !foul) { game.phase = 'finished'; game.winner = String(id); game.rolling = false; game.pendingShot = null; game.revision += 1; return { game: game, notice: 'Die Neun korrekt versenkt – du gewinnst!' }; }
    if (nine) { state.spotNine(game); }
    kept = !foul && shot.pocketed.some(function (ball) { return ball >= 1 && ball <= 8; });
    game.turn = kept ? String(id) : rival.id; game.ballInHand = foul ? rival.id : null; game.ballInHandHead = false; game.rolling = false; game.pendingShot = null; game.revision += 1;
    return { game: game, notice: foul ? 'Foul – ' + reason + '. ' + rival.nick + ' erhält freie Platzierung der Weißen.' : kept ? 'Gelocht – du bleibst am Tisch.' : rival.nick + ' ist am Zug.' };
  }
  return { finish: finish, candidates: function (game) { var lowest = state.lowest(game); return lowest ? [lowest] : []; } };
};
