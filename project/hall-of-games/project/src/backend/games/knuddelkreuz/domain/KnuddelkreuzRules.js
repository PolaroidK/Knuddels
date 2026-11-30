// Unveraenderliche Reihen-, Kreuz- und Wertungsregeln von Knuddelkreuz.
HOG.game.createKnuddelkreuzRules = function () {
  var rows = [
    { id: 'red', label: 'Rot', values: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
    { id: 'yellow', label: 'Gelb', values: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
    { id: 'green', label: 'Grün', values: [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2] },
    { id: 'blue', label: 'Blau', values: [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2] }
  ];
  function row(rowId) { return rows.filter(function (entry) { return entry.id === rowId; })[0] || null; }
  function indexOf(rowId, value) { var entry = row(rowId); return entry ? entry.values.indexOf(value) : -1; }
  function marks(sheet, rowId) { return sheet.rows[rowId] || []; }
  function locked(sheet, rowId) { return !!(sheet.closedRows && sheet.closedRows[rowId]); }
  function markCount(sheet, rowId) { return marks(sheet, rowId).length + (locked(sheet, rowId) ? 1 : 0); }
  function canCross(sheet, rowId, value, lockedRows) { var entry = row(rowId), index = indexOf(rowId, value), current = marks(sheet, rowId), last = entry && entry.values.length - 1; return index >= 0 && !lockedRows[rowId] && current.indexOf(value) < 0 && (!current.length || index > indexOf(rowId, current[current.length - 1])) && (index !== last || current.length >= 5); }
  function cross(sheet, rowId, value) { var entry = row(rowId), current = marks(sheet, rowId), closed; current.push(value); closed = value === entry.values[entry.values.length - 1]; if (closed) { sheet.closedRows[rowId] = true; } return { locked: closed, marks: markCount(sheet, rowId) }; }
  function scoreMarks(count) { return count * (count + 1) / 2; }
  function rowScore(sheet, rowId) { return scoreMarks(markCount(sheet, rowId)); }
  function score(sheet) { return rows.reduce(function (total, entry) { return total + rowScore(sheet, entry.id); }, -5 * sheet.misses); }
  function openWhiteRows(sheet, sum, lockedRows) { return rows.filter(function (entry) { return canCross(sheet, entry.id, sum, lockedRows); }).map(function (entry) { return { rowId: entry.id, value: sum }; }); }
  function openColourRows(sheet, dice, lockedRows) { var options = []; rows.forEach(function (entry) { dice.white.forEach(function (white, whiteIndex) { var value = white + dice.colours[entry.id]; if (canCross(sheet, entry.id, value, lockedRows)) { options.push({ rowId: entry.id, value: value, whiteIndex: whiteIndex }); } }); }); return options; }
  return { rows: rows, row: row, canCross: canCross, cross: cross, score: score, rowScore: rowScore, scoreMarks: scoreMarks, openWhiteRows: openWhiteRows, openColourRows: openColourRows };
};
