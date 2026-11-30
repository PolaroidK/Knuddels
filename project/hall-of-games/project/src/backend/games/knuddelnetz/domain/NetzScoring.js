// Eine nachvollziehbare Schlusswertung und eine preiswerte Vorschau für die Computerplanung.
HOG.game.createNetzScoring=function (networks,longest) {
  function quick(board) { var result=networks.inspect(board);result.total=result.networks+result.centres-result.errors;return result; }
  function score(board) { var result=quick(board);result.highway=longest(board,'H');result.railway=longest(board,'R');result.total+=result.highway+result.railway;return result; }
  return {score:score,quick:quick};
};
