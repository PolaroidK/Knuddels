// Resolves sets, colours and image URLs for the reusable 3D dice arena.
(function () {
  'use strict';

  var dice = window.HogDice3D;
  var SETS = {
    'hog-classic-3d': { basePath: '../../assets/dice/hog-classic-3d/', prefix: 'hog-classic-3d-', colours: ['red', 'blue', 'green', 'white', 'yellow'], alias: { turquoise: 'blue', cyan: 'blue', purple: 'blue', pink: 'red', orange: 'yellow' }, fallback: 'white' },
    player: { basePath: '../../assets/dice/player/', prefix: 'knuddelkreuz-', colours: ['red', 'blue', 'green', 'yellow', 'orange', 'pink', 'purple', 'turquoise'], sharedColors: { yellow: { basePath: '../../assets/dice/hog-classic-3d/', prefix: 'hog-classic-3d-' } }, alias: { cyan: 'turquoise', white: 'blue' }, fallback: 'blue' }
  };
  if (!dice) { throw new Error('HogDice3D muss vor HogDiceArenaAssets geladen werden.'); }
  // Die Mathematik des 3D-Würfels installiert einen allgemeinen Resolver ohne
  // Kenntnis der ausgelagerten gelben Spielertexturen. Die Arena übernimmt
  // deshalb bewusst den Resolver, damit sharedColors auch nach dieser
  // Lade-Reihenfolge erhalten bleiben.
  window.HogDiceAssetPath = function (config, colour, face) {
    var shared = config.sharedColors && config.sharedColors[colour], source = shared || config;
    return source.basePath + source.prefix + colour + '-' + face + (config.ext || '.png');
  };

  function setName(name) { var wanted = name || (document.body && document.body.getAttribute('data-hog-dice-set')) || 'player'; return SETS[wanted] ? wanted : 'player'; }
  function colour(name, value) { var set = SETS[name], resolved = String(value || '').toLowerCase(); if (set.alias[resolved]) { resolved = set.alias[resolved]; } return set.colours.indexOf(resolved) >= 0 && dice.colors.indexOf(resolved) >= 0 ? resolved : set.fallback; }
  function configure(name) { var selected = setName(name), set = SETS[selected]; dice.config({ basePath: set.basePath, prefix: set.prefix, ext: '.png', sharedColors: set.sharedColors || null }); return selected; }
  function makeSpecs(options) {
    var raw = options.values, values = raw && raw.length !== undefined && typeof raw !== 'string' ? Array.prototype.slice.call(raw) : [raw], colours = options.colours !== undefined ? options.colours : options.colour, selected = setName(options.set);
    return values.map(function (value, index) { var number = Math.round(Number(value)); if (!(number >= 1 && number <= 6)) { number = Math.max(1, Math.min(6, number || 1)); } return { value: number, colour: colour(selected, Array.isArray(colours) ? colours[index % colours.length] : colours), set: selected }; });
  }
  function preload(set, colours) { var selected = configure(set), list = Array.isArray(colours) ? colours : [colours]; dice.preload(list.filter(function (entry) { return entry !== undefined && entry !== null; }).map(function (entry) { return colour(selected, entry); })); }

  // Spiele mit regelbestimmenden Symbolflächen registrieren nur Texturen, keine eigene Würfeltechnik.
  function registerSet(name, config) {
    if (!/^[a-z][a-z0-9-]{0,39}$/.test(name) || SETS[name] || !config || typeof config.basePath !== 'string' || typeof config.prefix !== 'string' || !Array.isArray(config.colours) || !config.colours.length) { throw new Error('Ungültiger oder bereits vorhandener Würfelsatz.'); }
    if (!config.colours.every(function (entry) { return dice.colors.indexOf(entry) >= 0; }) || config.colours.indexOf(config.fallback) < 0) { throw new Error('Der Würfelsatz benötigt unterstützte Farben und eine gültige Grundfarbe.'); }
    SETS[name] = { basePath: config.basePath, prefix: config.prefix, colours: config.colours.slice(), fallback: config.fallback, alias: {} };
    return name;
  }

  window.HogDiceArenaAssets = { SETS: SETS, setName: setName, colour: colour, configure: configure, makeSpecs: makeSpecs, preload: preload, registerSet: registerSet };
}());
