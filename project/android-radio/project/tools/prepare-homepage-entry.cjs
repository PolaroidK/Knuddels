const fs = require('node:fs');
const path = require('node:path');

const hosting = path.resolve(__dirname, '../firebase/hosting');
const templates = path.join(hosting, 'templates');
const preview = path.join(hosting, 'preview');
const used = new Set(['homepage.html']);
const readText = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const shell = readText(path.join(templates, 'homepage.html'));
// Statische Zusammensetzung: keine neuen Abrufe oder DOM-Umbauten beim Seitenstart.
const html = shell.replace(/<!-- include: ([a-z-]+\.html) -->\r?\n/g, (_, name) => {
  if (used.has(name)) throw new Error('Doppelte Homepage-Vorlage: ' + name);
  used.add(name);
  const fragment = readText(path.join(templates, name));
  if (fragment.includes('<!-- include:')) throw new Error('Verschachtelte Homepage-Vorlagen sind nicht vorgesehen.');
  return fragment;
}).replace('<!doctype html>\n', '<!doctype html>\n<!-- Generiert aus hosting/templates/homepage.html; nur Vorlagen und Fachmodule bearbeiten. -->\n');
if (html.includes('<!-- include:') || /<style\b/i.test(html) || /<script\b(?![^>]*\bsrc=)[^>]*>/i.test(html)) {
  throw new Error('Homepage-Einstieg enthält nicht aufgelöste Vorlagen oder eingebettete Implementierungen.');
}
for (const file of fs.readdirSync(templates)) {
  if (!used.has(file)) throw new Error('Nicht verwendete Homepage-Vorlage: ' + file);
}
for (const [, file] of html.matchAll(/(?:src|href)="\.\/([^"?]+)(?:\?[^\"]*)?"/g)) {
  if (!fs.existsSync(path.join(preview, file))) throw new Error('Fehlende Homepage-Komponente: ' + file);
}
const output = path.join(preview, 'index.html');
if (process.argv.includes('--check')) {
  if (!fs.existsSync(output) || readText(output) !== html) {
    throw new Error('Bitte npm --prefix project/tools run prepare:homepage ausführen.');
  }
} else fs.writeFileSync(output, html);
console.log(`${used.size} fachliche Homepage-Vorlagen ${process.argv.includes('--check') ? 'mit dem Einstieg abgeglichen' : 'zusammengesetzt'}.`);
