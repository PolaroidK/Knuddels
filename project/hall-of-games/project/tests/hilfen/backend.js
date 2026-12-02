// Lädt Backendquellen in einen eigenen VM-Kontext. Die Ladereihenfolge eines Spiels stammt aus seinem
// Einstieg Hog<Spiel>Game.js, damit Tests keine eigene Modulliste pflegen. Zufall ist steuerbar.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const BACKEND = path.resolve(__dirname, '../../src/backend');
// Reine Kernbausteine ohne Plattformzugriff, die Spieldomänen über HOG.core nutzen.
const CORE = ['HogRandom', 'HogDice', 'HogAiLevels', 'HogPlayerColours', 'HogBoardSearch', 'HogComputerNames', 'HogPlayerMatchIndex', 'HogMonteCarlo', 'HogAiView']
  .map(name => 'core/' + name + '.js');

// Reproduzierbare Zufallsfolge (mulberry32) für gesteuerten Zufall.
function seeded(seed = 1) {
  let value = seed >>> 0;
  return function () {
    value = (value + 0x6D2B79F5) >>> 0;
    let next = Math.imul(value ^ (value >>> 15), 1 | value);
    next = (next + Math.imul(next ^ (next >>> 7), 61 | next)) ^ next;
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

function requiredFiles(entry) {
  const source = fs.readFileSync(path.join(BACKEND, entry), 'utf8');
  // Einzelne Aufrufe und Namenslisten der Form ['A', 'B'].forEach(function (name) { require('server/…' + name + '.js'); }).
  const single = [...source.matchAll(/require\('server\/([^']+)'\)/g)].map(match => ({ at: match.index, files: [match[1]] }));
  const lists = [...source.matchAll(/\[([^\]]*)\]\.forEach\(function \(name\) \{\s*require\('server\/([^']*)'\s*\+\s*name\s*\+\s*'([^']*)'\)/g)]
    .map(match => ({ at: match.index, files: [...match[1].matchAll(/'([^']+)'/g)].map(name => match[2] + name[1] + match[3]) }));
  return [...single, ...lists].sort((a, b) => a.at - b.at).flatMap(entry => entry.files);
}

// Fachquellen eines Spiels in der Reihenfolge seines Einstiegs: domain/ und shared/, ohne ui/ und Plattformanbindung.
function gameFiles(id) {
  const directory = path.join(BACKEND, 'games', id);
  const entry = fs.readdirSync(directory).find(name => /^Hog.+Game\.js$/.test(name));
  if (!entry) throw new Error('Spieleinstieg fehlt: games/' + id);
  const files = requiredFiles(path.join('games', id, entry)).filter(file => /^games\/[^/]+\/(?:domain|shared)\//.test(file));
  // Die Billardfamilie nutzt die gemeinsame Pooltechnik aus shared/pool.
  const pool = files.some(file => /\/domain\/(?:EightBall|NineBall|Snooker|Speedball)/.test(file))
    ? requiredFiles('shared/pool/HogPoolShared.js').filter(file => !file.includes('/ui/')) : [];
  return [...pool, ...files];
}

// Erzeugt einen Kontext mit HOG-Namensraum, Kernbausteinen und den angegebenen Dateien (relativ zu src/backend).
function loadBackend(files, { random = seeded(1), globals = {}, core = CORE } = {}) {
  const context = vm.createContext({ HOG: { core: {}, game: {}, games: {}, ui: {} }, Math: Object.assign(Object.create(Math), { random }), console, ...globals });
  const load = file => vm.runInContext(fs.readFileSync(path.join(BACKEND, file), 'utf8'), context, { filename: file });
  [...core, ...files].forEach(load);
  return { context, HOG: context.HOG, load };
}

function loadGame(id, options = {}) {
  return loadBackend([...gameFiles(id), ...(options.extra ?? [])], options);
}

const plain = value => JSON.parse(JSON.stringify(value));

module.exports = { BACKEND, seeded, gameFiles, loadBackend, loadGame, plain };
