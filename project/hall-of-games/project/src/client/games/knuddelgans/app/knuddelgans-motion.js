// Vermessene Feldzentren und zulässige sichtbare Routen; das Originalbrett bleibt unverändert.
(function () {
  function point(position) { var fields = window.HogGansFieldCoordinates, start = window.HogGansStartCoordinate; return position ? { x: fields[position - 1][0], y: fields[position - 1][1] } : { x: start[0], y: start[1] }; }
  function straight(from, to) { var direction = from <= to ? 1 : -1, value = from, route = []; while (value !== to) { value += direction; route.push(value); } return route; }
  function steps(from, to, via) { return via ? straight(from, via).concat(straight(via, to)) : straight(from, to); }
  function duration(root, from, to) { var left = point(from), right = point(to), width = root.clientWidth || 700, pixels = Math.hypot((right.x - left.x) * width / 100, (right.y - left.y) * width / 100); return Math.round(Math.max(180, Math.min(220, 170 + pixels * .3))); }
  function landing(type) { return type === 'gooseMove' ? 90 : 60; }
  function special(type) { return type === 'bridge' ? 780 : type === 'firstNine' ? 900 : 820; }
  window.HogGansMotion = { point: point, steps: steps, duration: duration, landing: landing, special: special };
}());
