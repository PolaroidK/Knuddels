'use strict';

// Erzeugt die GitHub-Release-Dateien einer UserApp aus dem geprüften Uploadstand:
//   <bereich>-userapp.zip    Inhalt des Uploadordners an der ZIP-Wurzel
//   <bereich>-freigabe.json  Freigabe im Format von createManifest (project/tools/userapp-inventory.cjs)
// Der Uploadstand entsteht mit derselben Buildlogik wie bei userapp-release.cjs, aber ohne lokale Bereitstellung.
// Aufruf: node project/tools/userapp-release-assets.cjs <bereich> --output <ordner unter build/<bereich>/> [--synthetisch]
// --synthetisch erlaubt die Beispielkonfiguration (Abnahmelauf ohne Veröffentlichung).
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { createManifest, inventory } = require('./userapp-inventory.cjs');
const { prepare, AREAS } = require('./userapp-release.cjs');

const repository = path.resolve(__dirname, '../..');

// --- ZIP (deterministisch: feste Zeitangabe 1. Januar 1980, UTF-8-Namen, Deflate) ---

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes) {
  let crc = 0xFFFFFFFF;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

const DOS_TIME = 0, DOS_DATE = (0 << 9) | (1 << 5) | 1, UTF8 = 0x0800;

function createZip(root, files) {
  const locals = [], centrals = [];
  let offset = 0;
  for (const file of files) {
    const data = fs.readFileSync(path.join(root, ...file.path.split('/')));
    const packed = zlib.deflateRawSync(data, { level: 9 });
    const name = Buffer.from(file.path, 'utf8');
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(UTF8, 6); local.writeUInt16LE(8, 8);
    local.writeUInt16LE(DOS_TIME, 10); local.writeUInt16LE(DOS_DATE, 12); local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(name.length, 26);
    locals.push(local, name, packed);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(UTF8, 8);
    central.writeUInt16LE(8, 10); central.writeUInt16LE(DOS_TIME, 12); central.writeUInt16LE(DOS_DATE, 14); central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(packed.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += local.length + name.length + packed.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  if (offset > 0xFFFFFFFF || files.length > 0xFFFF) throw new Error('Der Uploadstand ist für ein ZIP ohne Zip64 zu groß.');
  return Buffer.concat([...locals, directory, end]);
}

// Liest ein ZIP (nur Deflate und Speichern) und liefert Pfad, Größe und SHA-256 jedes Eintrags.
function readZip(buffer) {
  const end = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0) throw new Error('ZIP ohne Verzeichnisende.');
  const count = buffer.readUInt16LE(end + 10);
  let position = buffer.readUInt32LE(end + 16);
  const entries = [];
  for (let index = 0; index < count; index++) {
    if (buffer.readUInt32LE(position) !== 0x02014b50) throw new Error('Ungültiger ZIP-Verzeichniseintrag.');
    const method = buffer.readUInt16LE(position + 10), crc = buffer.readUInt32LE(position + 16);
    const packedSize = buffer.readUInt32LE(position + 20), nameLength = buffer.readUInt16LE(position + 28);
    const extraLength = buffer.readUInt16LE(position + 30), commentLength = buffer.readUInt16LE(position + 32);
    const local = buffer.readUInt32LE(position + 42);
    const name = buffer.toString('utf8', position + 46, position + 46 + nameLength);
    const dataStart = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
    const packed = buffer.subarray(dataStart, dataStart + packedSize);
    const data = method === 8 ? zlib.inflateRawSync(packed) : method === 0 ? packed : null;
    if (!data) throw new Error(`Nicht unterstützte ZIP-Methode ${method}: ${name}`);
    if (crc32(data) !== crc) throw new Error(`Prüfsumme im ZIP weicht ab: ${name}`);
    entries.push({ path: name, size: data.length, sha256: crypto.createHash('sha256').update(data).digest('hex') });
    position += 46 + nameLength + extraLength + commentLength;
  }
  return entries.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
}

// ZIP-Inhalt und Freigabe müssen Datei für Datei übereinstimmen.
function verifyAssets(zipFile, manifestFile) {
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  if (manifest.schemaVersion !== 1 || !Array.isArray(manifest.files)) throw new Error('Freigabe hat ein unbekanntes Format.');
  const entries = readZip(fs.readFileSync(zipFile));
  if (JSON.stringify(entries) !== JSON.stringify(manifest.files)) throw new Error('ZIP-Inhalt und Freigabe stimmen nicht überein.');
  return { fileCount: entries.length, manifest };
}

function writeAssets(area, candidate, metadata, output) {
  const manifest = createManifest(candidate, metadata);
  fs.mkdirSync(output, { recursive: true });
  const zipFile = path.join(output, `${area}-userapp.zip`), manifestFile = path.join(output, `${area}-freigabe.json`);
  fs.writeFileSync(zipFile, createZip(candidate, manifest.files));
  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + '\n');
  if (JSON.stringify(inventory(candidate)) !== JSON.stringify(manifest.files)) throw new Error('Der Uploadstand wurde während der Paketierung verändert.');
  verifyAssets(zipFile, manifestFile);
  return { zipFile, manifestFile, fileCount: manifest.files.length, releaseId: manifest.releaseId };
}

function main(args) {
  const [area, option, outputArg, ...rest] = args;
  const synthetic = rest.includes('--synthetisch');
  if (!AREAS.includes(area) || option !== '--output' || !outputArg || rest.some(arg => arg !== '--synthetisch')) {
    throw new Error(`Aufruf: node project/tools/userapp-release-assets.cjs <${AREAS.join('|')}> --output <ordner> [--synthetisch]`);
  }
  const output = path.resolve(repository, outputArg), buildRoot = path.join(repository, 'build', area);
  if (!output.startsWith(buildRoot + path.sep)) throw new Error('Der Ausgabeordner muss unter build/<Bereich>/ liegen.');
  const { candidate, metadata } = prepare(area, { productive: !synthetic, checks: [] });
  if (output === candidate || output.startsWith(candidate + path.sep) || candidate.startsWith(output + path.sep)) {
    throw new Error('Uploadstand und Ausgabeordner müssen getrennt sein.');
  }
  const result = writeAssets(area, candidate, metadata, output);
  console.log(`Release-Dateien: ${path.relative(repository, result.zipFile)} und ${path.relative(repository, result.manifestFile)}; ${result.fileCount} Dateien.`);
}

if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error('UserApp-Release-Dateien fehlgeschlagen: ' + error.message); process.exitCode = 1; }
}
module.exports = { createZip, readZip, verifyAssets, writeAssets, crc32 };
