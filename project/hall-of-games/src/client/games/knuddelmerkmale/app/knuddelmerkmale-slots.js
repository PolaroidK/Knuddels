// Gemessene Mitten der Lederfelder im Brett v2 (1254 px), einschließlich 105 % Materialhöhe.
// Brett und Auswahlschale verwenden dieselben Koordinaten und quadratischen Zielbereiche.
window.HogMerkmaleSlots = { board: Array.from({ length: 16 }, function (_, index) { return { id: index, x: [15.63, 38.56, 61.36, 84.21][index % 4], y: [15.74, 38.90, 62.08, 85.07][Math.floor(index / 4)] }; }), selection: Array.from({ length: 16 }, function (_, index) { return index; }) };
