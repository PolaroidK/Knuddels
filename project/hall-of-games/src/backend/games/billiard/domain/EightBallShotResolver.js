// Wertet einen simulierten Stoß aus und schreibt nur den Matchzustand fort.
HOG.game.createEightBallShotResolver = function (state) {
  function candidates(game, id) { var group = game.groups[id]; return group && state.remaining(game, group) === 0 ? [8] : group ? state.groupBalls(group) : state.groupBalls('voll').concat(state.groupBalls('halb')); }
  function applyBoard(game, shot) { shot.pocketed.forEach(function (ball) { game.onTable[ball] = false; }); game.board = shot.board; game.breakShot = false; }
  function called(shot) { return shot.pocketed.indexOf(Number(shot.callBall)) !== -1 && Number(shot.pockets && shot.pockets[shot.callBall]) === Number(shot.callPocket); }
  function pendingBreakChoice(game, chooser, type, actions, head) { game.turn = chooser; game.ballInHand = head ? chooser : null; game.ballInHandHead = !!head; game.breakDecision = { chooser: chooser, type: type, actions: actions }; game.rolling = false; game.pendingShot = null; game.revision += 1; }
  function finish(game, id, shot) {
    var rival = state.other(game, id), own = game.groups[id], before = own ? state.remaining(game, own) : -1, potted, assigned, foul, reason, eight, wrongPocket, wrongTarget, kept, wasBreak = game.breakShot, announced;
    shot = shot || {}; shot.pocketed = shot.pocketed || []; shot.railBalls = shot.railBalls || [];
    reason = HOG.game.poolFoulReason(game.groups[id], game.groups[id] ? state.remaining(game, game.groups[id]) : 0, wasBreak, shot, game.rules); foul = !!reason; eight = shot.pocketed.indexOf(8) !== -1;
    if (wasBreak && eight) { applyBoard(game, shot); pendingBreakChoice(game, shot.scratch ? rival.id : String(id), 'eight-on-break', ['rerack', 'spot-eight'], !!shot.scratch); return { game: game, notice: 'Die Acht fiel beim Anstoß. Wähle Tisch neu aufbauen oder die Acht aufsetzen.' }; }
    applyBoard(game, shot); potted = shot.pocketed.map(state.groupOf).filter(function (group) { return !!group; }); announced = !game.rules.callShot || !!shot.safety || called(shot); assigned = !wasBreak && !own && potted[0] && announced ? potted[0] : null;
    if (assigned && !foul) { game.groups[id] = assigned; game.groups[rival.id] = assigned === 'voll' ? 'halb' : 'voll'; own = assigned; }
    HOG.game.updateEightTarget(game, id, shot, own);
    wrongTarget = eight && !HOG.game.eightPocketMatches(game, id, shot, own, before); wrongPocket = wrongTarget || eight && game.rules.callShot && !called(shot);
    if (eight) { game.phase = 'finished'; game.winner = !foul && own && before === 0 && !wrongPocket ? String(id) : rival.id; game.rolling = false; game.pendingShot = null; game.revision += 1; return { game: game, notice: game.winner === String(id) ? 'Schwarze Acht korrekt versenkt – du gewinnst!' : wrongTarget ? 'Die Acht muss ins markierte gegenüberliegende Loch – du verlierst.' : wrongPocket ? 'Die Acht wurde nicht korrekt angesagt – du verlierst.' : 'Die Acht war zu früh oder ein Foul – du verlierst.' }; }
    kept = !foul && !shot.safety && (wasBreak ? potted.length > 0 : own && announced && shot.pocketed.some(function (ball) { return state.groupOf(ball) === own; })); game.turn = kept ? String(id) : rival.id; game.ballInHand = foul ? rival.id : null; game.ballInHandHead = foul && wasBreak; game.rolling = false; game.pendingShot = null; game.revision += 1;
    return { game: game, notice: foul ? 'Foul – ' + reason + '. ' + rival.nick + ' erhält freie Platzierung der Weißen.' : assigned ? HOG.game.formatEightBallGroupNotice(game.players, id, rival, own) : shot.safety ? 'Sicherheitsstoß – ' + rival.nick + ' ist am Zug.' : !announced ? 'Ansage nicht erfüllt – ' + rival.nick + ' ist am Zug.' : kept ? 'Gelocht – du bleibst am Tisch.' : rival.nick + ' ist am Zug.' };
  }
  function resolveBreakChoice(game, id, action) {
    var choice = game && game.breakDecision, chooser = choice && choice.chooser, ballInHand, head;
    if (!choice || chooser !== String(id) || choice.actions.indexOf(action) === -1) { return { error: 'Diese Anstoßentscheidung ist nicht verfügbar.' }; }
    if (action === 'rerack') { state.resetRack(game); game.turn = chooser; }
    else if (action === 'spot-eight') { ballInHand = game.ballInHand; head = game.ballInHandHead; state.spotEight(game); game.turn = chooser; game.breakShot = false; game.ballInHand = ballInHand; game.ballInHandHead = head; game.breakDecision = null; }
    else { game.turn = chooser; game.breakShot = false; game.breakDecision = null; }
    game.rolling = false; game.pendingShot = null; game.revision += 1;
    return { game: game, notice: action === 'rerack' ? 'Tisch neu aufgebaut – der gewählte Spieler stößt an.' : action === 'spot-eight' ? 'Die Acht wurde aufgesetzt.' : 'Der Tisch wird aus der aktuellen Position übernommen.' };
  }
  return { candidates: candidates, finish: finish, resolveBreakChoice: resolveBreakChoice };
};
