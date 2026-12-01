const fs = require('node:fs');
const path = require('node:path');
const base = path.resolve(__dirname, '../firebase');
const check = process.argv.includes('--check');
const leading = path.join(base, 'functions/permissions.js');
const source = fs.readFileSync(leading);
// Bytegleiche Serverkopien für die übrigen drei Codebases.
for (const module of ['functions-publish', 'functions-desktop', 'functions-read']) {
  const target = path.join(base, module, 'permissions.generated.js');
  if (check) {
    if (!fs.existsSync(target) || !source.equals(fs.readFileSync(target))) throw Error('Rechteprüfung weicht ab: ' + module);
  } else fs.writeFileSync(target, source);
}
// Browserfassung: nur Schlüssel und Seitenzuordnung, keine Serverlogik.
const { ASSIGNABLE_KEYS, PAGE_KEYS, PAGE_DRAFT_KEYS } = require(leading);
const json = value => JSON.stringify(value);
const browser = '// Generiert aus functions/permissions.js mit project/tools/prepare-permissions.cjs; nur dort bearbeiten.\n'
  + `export const ASSIGNABLE_KEYS = Object.freeze(${json(ASSIGNABLE_KEYS)});\n`
  + `export const PAGE_KEYS = Object.freeze(${json(PAGE_KEYS)});\n`
  + `export const PAGE_DRAFT_KEYS = Object.freeze(${json(PAGE_DRAFT_KEYS)});\n`;
const browserTarget = path.join(base, 'hosting/preview/permissions.generated.mjs');
if (check) {
  if (!fs.existsSync(browserTarget) || fs.readFileSync(browserTarget, 'utf8').replace(/\r\n/g, '\n') !== browser) throw Error('Browser-Rechteschlüssel weichen ab: bitte node project/tools/prepare-permissions.cjs ausführen.');
} else fs.writeFileSync(browserTarget, browser);
console.log('Gemeinsame Rechteprüfung für vier getrennte Firebase-Codebases bytegleich; Browser-Rechteschlüssel abgeglichen.');
