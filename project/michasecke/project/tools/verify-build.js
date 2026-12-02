'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { distRoot } = require('../../../tools/testing/paths.cjs').areaPaths('michasecke');

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

function verifyBuild(outputDirectory) {
  const output = path.resolve(outputDirectory);
  assert(fs.existsSync(output), `Build-Ausgabe fehlt: ${output}`);
  const topLevel = fs.readdirSync(output).sort();
  assert.deepStrictEqual(topLevel, ['app.config', 'config.js', 'main.js', 'server', 'www'], 'Build enthält unerwartete Dateien oder Verzeichnisse.');
  assert(!fs.existsSync(path.join(output, 'API')), 'API-Referenzen wurden versehentlich ausgeliefert.');
  assert(!fs.existsSync(path.join(output, 'Emulator')), 'Emulator wurde versehentlich ausgeliefert.');
  const files = walk(output);
  const allowedExtensions = new Set(['.config', '.js', '.html', '.css', '.png', '.wav']);
  files.forEach(file => assert(allowedExtensions.has(path.extname(file).toLowerCase()), `Build enthält einen nicht erlaubten Dateityp: ${path.relative(output, file)}`));
  const textFiles = files.filter(file => /\.(?:js|html|css)$/i.test(file));
  textFiles.forEach(file => assert(fs.readFileSync(file, 'utf8').length < 9500, `${path.relative(output, file)} überschreitet 9.500 Zeichen.`));
  return textFiles.length;
}

if (require.main === module) {
  const output = process.argv[2] ? path.resolve(process.argv[2]) : distRoot;
  const count = verifyBuild(output);
  console.log(`Buildprüfung erfolgreich: ${count} ausgelieferte Textdateien, API und Emulator ausgeschlossen.`);
}

module.exports = verifyBuild;
