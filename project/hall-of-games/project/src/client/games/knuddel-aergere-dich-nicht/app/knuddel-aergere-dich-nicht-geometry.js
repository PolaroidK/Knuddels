// Bewahrt die am Originalbrett gemessenen Lauf-, Haus- und Zielkoordinaten.
(function () {
  var starts = [0, 10, 20, 30];
  // Jeder Mittelpunkt wurde direkt aus dem 1.254px-Brettbild gemessen.
  var trackPositions = [
    { x: 91.71, y: 58.32 }, { x: 83.29, y: 58.29 }, { x: 74.90, y: 58.29 }, { x: 66.52, y: 58.29 }, { x: 58.01, y: 58.29 },
    { x: 58.00, y: 66.67 }, { x: 58.00, y: 74.74 }, { x: 58.00, y: 82.78 }, { x: 57.99, y: 90.88 }, { x: 49.96, y: 90.89 },
    { x: 41.91, y: 90.87 }, { x: 41.92, y: 82.77 }, { x: 41.92, y: 74.75 }, { x: 41.93, y: 66.67 }, { x: 41.93, y: 58.28 },
    { x: 33.41, y: 58.29 }, { x: 25.00, y: 58.29 }, { x: 16.63, y: 58.29 }, { x: 8.21, y: 58.32 }, { x: 8.19, y: 49.99 },
    { x: 8.19, y: 41.48 }, { x: 16.62, y: 41.53 }, { x: 25.01, y: 41.54 }, { x: 33.40, y: 41.56 }, { x: 41.93, y: 41.59 },
    { x: 41.93, y: 32.71 }, { x: 41.94, y: 24.70 }, { x: 41.94, y: 16.61 }, { x: 41.93, y: 8.62 }, { x: 49.98, y: 8.58 },
    { x: 57.99, y: 8.56 }, { x: 58.00, y: 16.59 }, { x: 58.00, y: 24.68 }, { x: 57.99, y: 32.72 }, { x: 58.01, y: 41.59 },
    { x: 66.53, y: 41.56 }, { x: 74.89, y: 41.54 }, { x: 83.28, y: 41.54 }, { x: 91.70, y: 41.49 }, { x: 91.75, y: 49.98 }
  ];
  var goalPositions = [
    [{ x: 83.29, y: 50.00 }, { x: 74.90, y: 50.00 }, { x: 66.52, y: 50.00 }, { x: 58.01, y: 50.00 }],
    [{ x: 50.00, y: 82.77 }, { x: 50.00, y: 74.75 }, { x: 50.00, y: 66.67 }, { x: 50.00, y: 58.28 }],
    [{ x: 16.62, y: 50.00 }, { x: 25.01, y: 50.00 }, { x: 33.40, y: 50.00 }, { x: 41.93, y: 50.00 }],
    [{ x: 50.00, y: 16.61 }, { x: 50.00, y: 24.70 }, { x: 50.00, y: 32.71 }, { x: 50.00, y: 41.59 }]
  ];
  var cornerWords = [
    { text: 'Knuddel', x: 30, y: 35 }, { text: 'ärgere', x: 70, y: 35 },
    { text: 'dich', x: 30, y: 65 }, { text: 'nicht', x: 70, y: 65 }
  ];
  function seat(state, value) { return state.players.length === 2 && value === 1 ? 2 : value; }
  function homeIndex(state, piece) { return state.tokens.filter(function (item) { return item.owner === piece.owner; }).indexOf(piece); }
  function place(state, piece, progress) {
    var selected = seat(state, piece.seat), index = homeIndex(state, piece), bases = [{x:81.42,y:81.10},{x:18.34,y:81.02},{x:18.50,y:18.34},{x:81.34,y:18.34}], base;
    if (progress < 0) { base = bases[selected]; return { x: base.x + (index % 2 ? 6.1 : -6.1), y: base.y + (index > 1 ? 6.1 : -6.1) }; }
    return progress >= 40 ? goalPositions[selected][progress - 40] : trackPositions[(starts[selected] + progress) % 40];
  }
  function pathFor(state, piece, from, to) {
    var path = [], progress;
    for (progress = Math.max(0, from + 1); progress <= to; progress += 1) { path.push(place(state, piece, progress)); }
    return path;
  }
  window.HogAergereGeometry = { place: place, pathFor: pathFor, seat: seat, starts: starts, track: trackPositions, goals: goalPositions, words: cornerWords };
}());
