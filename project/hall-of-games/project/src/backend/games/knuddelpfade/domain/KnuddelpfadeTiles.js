// Erzeugt alle Wegpaarungen und fasst Drehvarianten zu den 35 Tsuro-Vorlagen zusammen.
HOG.game.createKnuddelpfadeTiles = function () {
  var catalog = {};
  function normalize(rotation) { return ((Number(rotation) || 0) % 4 + 4) % 4; }
  function specification(pairs, turn) { return pairs.map(function (pair) { return pair.map(function (port) { return (port + turn * 2) % 8; }).sort(function (left, right) { return left - right; }).join('-'); }).sort().join(','); }
  function allPairings(ports) { var first, results = [], index; if (!ports.length) { return [[]]; } first = ports[0]; for (index = 1; index < ports.length; index += 1) { allPairings(ports.slice(1, index).concat(ports.slice(index + 1))).forEach(function (rest) { results.push([[first, ports[index]]].concat(rest)); }); } return results; }
  function canonical(pairs) { return [0, 1, 2, 3].map(function (turn) { return specification(pairs, turn); }).sort()[0]; }
  function mapping(spec) { var routes = [], pairs = spec.split(','), index, pair, left, right; for (index = 0; index < pairs.length; index += 1) { pair = pairs[index].split('-'); left = Number(pair[0]); right = Number(pair[1]); routes[left] = right; routes[right] = left; } return routes; }
  allPairings([0, 1, 2, 3, 4, 5, 6, 7]).map(canonical).filter(function (value, index, values) { return values.indexOf(value) === index; }).sort().forEach(function (spec, index) { catalog['tile-' + ('0' + (index + 1)).slice(-2)] = mapping(spec); });
  function exit(tile, entry) { var rotation = normalize(tile.rotation), baseEntry = (Number(entry) - rotation * 2 + 8) % 8, routes = catalog[tile.template], baseExit = routes && routes[baseEntry]; return baseExit === undefined ? null : (baseExit + rotation * 2) % 8; }
  function connections(template) { return catalog[template] ? catalog[template].slice() : null; }
  function templates() { return Object.keys(catalog); }
  return { exit: exit, templates: templates, connections: connections, normalize: normalize };
};
