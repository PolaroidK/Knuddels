const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const zlib = require('node:zlib');

const cards = path.resolve(__dirname, '../../src/client/assets/cards/french');
const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const expected = ['back.png'].concat(['H', 'D', 'S', 'C'].flatMap((suit) => ranks.map((rank) => suit + '-' + rank + '.png'))).sort();

function paeth(left, up, diagonal) { const p = left + up - diagonal, a = Math.abs(p - left), b = Math.abs(p - up), c = Math.abs(p - diagonal); return a <= b && a <= c ? left : b <= c ? up : diagonal; }
function corners(file) {
  const image = fs.readFileSync(file), parts = []; let offset = 8, width, height, depth, type, interlace;
  while (offset < image.length) { const length = image.readUInt32BE(offset), name = image.toString('ascii', offset + 4, offset + 8), data = image.subarray(offset + 8, offset + 8 + length); if (name === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); depth = data[8]; type = data[9]; interlace = data[12]; } if (name === 'IDAT') { parts.push(data); } offset += length + 12; }
  assert.deepEqual([width, height, depth, type, interlace], [1200, 1680, 8, 6, 0], path.basename(file));
  const raw = zlib.inflateSync(Buffer.concat(parts)), rowLength = width * 4, row = Buffer.alloc(rowLength), previous = Buffer.alloc(rowLength); let position = 0, result;
  for (let y = 0; y < height; y += 1) { const filter = raw[position++]; for (let x = 0; x < rowLength; x += 1) { const value = raw[position++], left = x < 4 ? 0 : row[x - 4], up = previous[x], diagonal = x < 4 ? 0 : previous[x - 4]; row[x] = filter === 0 ? value : filter === 1 ? (value + left) & 255 : filter === 2 ? (value + up) & 255 : filter === 3 ? (value + Math.floor((left + up) / 2)) & 255 : (value + paeth(left, up, diagonal)) & 255; } if (y === 0 || y === height - 1) { result = (result || []).concat([row[3], row[rowLength - 1]]); } row.copy(previous); }
  return result;
}

test('liefert das vollständige französische Blatt mit stabilen Karten-IDs', () => {
  const variants = ['H','D','S','C'].flatMap(suit => [suit + '-10-corrected-v2.png', ...['J','Q','K'].map(rank => suit + '-' + rank + '-court-v2.png')]);
  assert.deepEqual(fs.readdirSync(cards).filter((name) => name.endsWith('.png')).sort(), expected.concat(variants).sort());
  expected.filter((name) => name !== 'back.png').forEach((name) => assert.deepEqual(corners(path.join(cards, name)), [0, 0, 0, 0], name));
  const back = fs.readFileSync(path.join(cards, 'back.png'));
  assert.deepEqual([back.readUInt32BE(16), back.readUInt32BE(20), back[24], back[25]], [1060, 1484, 8, 2]);
});

test('baut gemeinsame Kartenassets automatisch in den dist-Stand ein', () => {
  const build = fs.readFileSync(path.resolve(__dirname, '../../tools/buildDist.js'), 'utf8');
  assert.match(build, /listFiles\(CLIENT, CLIENT\)/);
  const { cacheRevisions } = require('../../tools/cacheRevisions');
  const packages = require('../../config/game-packages');
  const sources = ['assets/cards/french/back.png', 'games/knack/index.html', 'games/mau-mau/index.html', 'games/knuno/index.html'].map((file) => ({ key: 'client/' + file, file }));
  const before = cacheRevisions(sources, [], packages, (file) => file);
  const after = cacheRevisions(sources, [], packages, (file) => file + (file === 'assets/cards/french/back.png' ? '\nÄnderung' : ''));
  assert.notEqual(after.default, before.default, 'Kartenassets aktualisieren auch gemeinsame Ressourcen-URLs');
  assert.notEqual(after.games.knack, before.games.knack);
  assert.notEqual(after.games['mau-mau'], before.games['mau-mau']);
  assert.equal(after.games.knuno, before.games.knuno);
});

test('zeigt Knack-Karten in lesbarer Spielgröße an', () => {
  const styles = fs.readFileSync(path.resolve(__dirname, '../../src/client/games/knack/styles/knack.css'), 'utf8');
  assert.match(styles, /table-zone \.knack-card\{[^}]*width:100px/);
  assert.match(styles, /hand-zone \.knack-card\{width:clamp\(78px,11vw,96px\)\}/);
});
