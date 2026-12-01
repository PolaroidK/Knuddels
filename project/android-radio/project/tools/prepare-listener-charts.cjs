const fs = require('node:fs');
const path = require('node:path');
const source = path.resolve(__dirname, '../firebase/hosting/preview/history-data.mjs');
const target = path.resolve(__dirname, '../firebase/functions/song-rating-history.generated.js');
const input = fs.readFileSync(source, 'utf8');
if ((input.match(/export /g) || []).length !== 1 || !input.includes('export function parseHistoryTracks(')) throw new Error('Der gemeinsame Historienparser hat ein unbekanntes Format.');
const output = '// Generiert aus hosting/preview/history-data.mjs; nur dort bearbeiten.\n' +
  input.replace('export function ', 'function ') + '\nmodule.exports = { parseHistoryTracks };\n';
if (process.argv.includes('--check')) {
  if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== output) throw new Error('Bitte node project/tools/prepare-listener-charts.cjs ausführen.');
} else fs.writeFileSync(target, output, 'utf8');
