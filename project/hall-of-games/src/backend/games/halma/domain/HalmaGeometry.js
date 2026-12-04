// Beschreibt das sechszackige Sternhalma-Brett und seine festen Lager.
HOG.game.createHalmaGeometry = function () {
  var cells = {}, camps = [[], [], [], [], [], []], directions = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  function key(q, r) { return q + ':' + r; }
  function add(q, r, camp, row, column) { var value = { id: key(q, r), q: q, r: r, camp: camp === undefined ? null : camp, row: row, column: column }; cells[value.id] = value; if (camp !== undefined) { camps[camp].push(value.id); } }
  function rotate(q, r, turns) { var next, count; for (count = 0; count < turns; count += 1) { next = [-r, q + r]; q = next[0]; r = next[1]; } return [q, r]; }
  function build() {
    var q, r, row, column, point, camp;
    for (r = -4; r <= 4; r += 1) { for (q = Math.max(-4, -r - 4), column = 0; q <= Math.min(4, -r + 4); q += 1, column += 1) { add(q, r, undefined, r + 4, column); } }
    for (camp = 0; camp < 6; camp += 1) { for (row = 0; row < 4; row += 1) { for (column = 0; column <= row; column += 1) { point = rotate(4 - row + column, -8 + row, camp); add(point[0], point[1], camp, row, column); } } }
  }
  build();
  function distance(a, b) { return Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r), Math.abs((-a.q - a.r) - (-b.q - b.r))); }
  return {
    cells: function () { return Object.keys(cells).map(function (id) { return cells[id]; }); },
    has: function (id) { return !!cells[id]; },
    get: function (id) { return cells[id] || null; },
    camps: function (seat) { return camps[seat].slice(); },
    opposite: function (seat) { return (seat + 3) % 6; },
    neighbours: function (id) { var origin = cells[id]; return origin ? directions.map(function (step) { return cells[key(origin.q + step[0], origin.r + step[1])] || null; }).filter(Boolean) : []; },
    landing: function (from, over) { var start = cells[from], middle = cells[over], q, r; if (!start || !middle) { return null; } q = middle.q * 2 - start.q; r = middle.r * 2 - start.r; return cells[key(q, r)] || null; },
    distance: function (from, to) { return cells[from] && cells[to] ? distance(cells[from], cells[to]) : Infinity; },
    percentage: function (id) { var point = cells[id], x, y, angle, dx, dy, width; if (!point) { return null; } if (point.camp === null) { width = Math.min(4, -point.r - 4) - Math.max(-4, -point.r - 4) + 1; return { x: 50 + (point.column - (width - 1) / 2) * 5.25, y: 50 + (point.row - 4) * 3.9 }; } x = 50 + (point.column - point.row / 2) * 5.25; y = 7.7 + point.row * 4; angle = point.camp * Math.PI / 3; dx = x - 50; dy = y - 50; y = 50 + dx * Math.sin(angle) + dy * Math.cos(angle); return { x: 50 + dx * Math.cos(angle) - dy * Math.sin(angle), y: y + (point.camp === 3 ? -5.2 : 0) }; }
  };
};
