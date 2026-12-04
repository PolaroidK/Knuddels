// Hält die wiederverwendbare Farbauswahl und die eindeutige Vergabe für Spielende.
HOG.core.playerColours = (function () {
  var values = ['red', 'yellow', 'blue', 'green', 'orange', 'purple', 'pink', 'turquoise'], palettes = { standard:values, halma:['red', 'yellow', 'green', 'blue', 'purple', 'turquoise'] };
  var labels = { red:'Rot', yellow:'Gelb', blue:'Blau', green:'Grün', orange:'Orange', purple:'Lila', pink:'Pink', turquoise:'Türkis' };
  var pending = {};
  function palette(name) { return (palettes[name] || values).slice(); }
  function option(name, defaultColour, perPlayer) { var allowed = palette(name || 'standard'); return { id:'colour', label:'Dein Knuddel', values:allowed, labels:labels, default:allowed.indexOf(defaultColour) >= 0 ? defaultColour : allowed[0], perPlayer:perPlayer !== false }; }
  function remember(playerId, colour) { pending[String(playerId)] = colour; }
  function assign(players) {
    var used = {};
    return (players || []).map(function (entry, index) {
      var copy = {}, requested = entry.colour || entry.options && entry.options.colour || pending[String(entry.id)], colour = values.indexOf(requested) >= 0 && !used[requested] ? requested : values.filter(function (value) { return !used[value]; })[0] || values[index % values.length];
      Object.keys(entry).forEach(function (key) { copy[key] = entry[key]; }); copy.colour = colour; delete pending[String(entry.id)]; used[colour] = true; return copy;
    });
  }
  return { option:option, palette:palette, remember:remember, assign:assign, values:values.slice() };
}());
