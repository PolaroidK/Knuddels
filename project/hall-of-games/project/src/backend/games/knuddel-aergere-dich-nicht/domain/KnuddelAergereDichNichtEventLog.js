// Hält serverentschiedene Spielereignisse in einer kleinen, fortlaufenden Historie.
HOG.game.createKnuddelAergereDichNichtEventLog = function () {
  function copy(source) { var result = {}; Object.keys(source || {}).forEach(function (key) { result[key] = source[key]; }); return result; }
  function record(game, type, data) { var event = copy(data); event.seq = ++game.eventSeq; event.type = type; game.last = event; game.events.push(event); if (game.events.length > 32) { game.events.shift(); } return event; }
  function projectEvent(entry, playerId) {
    var event = copy(entry);
    if (event.activePlayer) { event.turn = event.activePlayer === String(playerId) ? 'you' : 'opponent'; }
    if (event.legal && event.turn !== 'you') { event.legal = []; }
    if (event.winner) { event.winner = event.winner === String(playerId) ? 'you' : 'opponent'; }
    return event;
  }
  function project(game, playerId) { return game.events.slice(-12).map(function (entry) { return projectEvent(entry, playerId); }); }
  function result(game, notice, sequence) { return { game: game, notice: notice || game.notice, events: game.events.filter(function (entry) { return entry.seq > sequence; }) }; }
  return { record: record, project: project, projectEvent: projectEvent, result: result };
};
