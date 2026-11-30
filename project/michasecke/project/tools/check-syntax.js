'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const vm = require('vm');
const layout = require('./project-layout');

function fail(message) {
  console.error(message);
  process.exit(1);
}

function jsFiles(target) {
  if (!fs.existsSync(target)) return [];
  const stat = fs.statSync(target);
  if (stat.isFile()) return target.endsWith('.js') ? [target] : [];
  return fs.readdirSync(target, { withFileTypes: true })
    .filter(entry => entry.name !== 'node_modules')
    .flatMap(entry => jsFiles(path.join(target, entry.name)));
}

function runtimePath(file) {
  const backend = layout.backendSource;
  if (file === path.join(backend, 'config.js')) return 'config.js';
  const useCases = path.join(backend, 'application', 'use-cases');
  const services = path.join(backend, 'application', 'services');
  if (file.startsWith(useCases + path.sep)) return `server/use-cases/${path.relative(useCases, file).replace(/\\/g, '/')}`;
  if (file.startsWith(services + path.sep)) return `server/services/${path.relative(services, file).replace(/\\/g, '/')}`;
  return `server/${path.relative(backend, file).replace(/\\/g, '/')}`;
}

const backendFiles = jsFiles(layout.backendSource);
const clientFiles = jsFiles(layout.clientSource);
// Die Emulator-Laufzeit prüft ihr eigener Bereich; hier nur die App-Dateien.
const files = backendFiles.concat(clientFiles, jsFiles(path.join(layout.projectRoot, 'tests')),
  jsFiles(path.join(layout.projectRoot, 'tools')));

for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { cwd: layout.areaRoot, stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status || 1);
}

const mainSource = fs.readFileSync(path.join(layout.backendSource, 'main.js'), 'utf8');
const manifestFiles = ['foundation-module-manifest.js', 'application-module-manifest.js']
  .map(name => path.join(layout.backendSource, 'composition', name));
const manifestSource = manifestFiles.map(file => fs.readFileSync(file, 'utf8')).join('\n');
const loaded = new Set([...(mainSource + '\n' + manifestSource)
  .matchAll(/['"]((?:config|server\/[A-Za-z0-9_\/-]+)\.js)['"]/g)].map(match => match[1]));
const manifestFileSet = new Set(manifestFiles);
const existing = new Set(backendFiles
  .filter(file => !manifestFileSet.has(file) && path.basename(file) !== 'main.js')
  .map(runtimePath));
const missing = [...loaded].filter(name => !existing.has(name) &&
  !['server/foundation-module-manifest.js', 'server/application-module-manifest.js'].includes(name));
const dead = [...existing].filter(name => !loaded.has(name));
if (missing.length || dead.length) fail(`Servermodule stimmen nicht: fehlend=${missing.join(', ')} ungenutzt=${dead.join(', ')}`);

const appSource = backendFiles.map(file => fs.readFileSync(file, 'utf8')).join('\n');
const definitions = new Set([...appSource.matchAll(/App\.(_[A-Za-z0-9]+)\s*=\s*function/g)].map(match => match[1]));
const references = new Set([...appSource.matchAll(/this\.(_[A-Za-z0-9]+)\s*\(/g)].map(match => match[1]));
const unresolved = [...references].filter(name => !definitions.has(name));
if (unresolved.length) fail(`Fehlende interne App-Methoden: ${unresolved.sort().join(', ')}`);

const htmlFiles = fs.readdirSync(layout.clientSource).filter(name => name.endsWith('.html'));
const referencedHtml = new Set([...appSource.matchAll(/['"]([A-Za-z0-9-]+\.html)['"]/g)].map(match => match[1]));
const unusedHtml = htmlFiles.filter(name => !referencedHtml.has(name));
const missingHtml = [...referencedHtml].filter(name => !htmlFiles.includes(name));
if (unusedHtml.length || missingHtml.length) fail(`HTML-Dateien stimmen nicht: fehlend=${missingHtml.join(', ')} ungenutzt=${unusedHtml.join(', ')}`);

for (const html of htmlFiles) {
  const source = fs.readFileSync(path.join(layout.clientSource, html), 'utf8');
  const scripts = [...source.matchAll(/<script\s+src=["']([^"']+\.js(?:\?[^"']*)?)["'][^>]*><\/script>/gi)]
    .map(match => match[1].split('?')[0]);
  scripts.forEach(script => {
    if (!fs.existsSync(path.join(layout.clientSource, script))) fail(`Clientmodul fehlt: ${script}`);
  });
  [...source.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].forEach((match, index) => {
    try {
      new vm.Script(match[1], { filename: `${html}#script-${index + 1}` });
    } catch (error) {
      fail(`Ungültiges Client-JavaScript: ${error.message}`);
    }
  });
}

console.log(`Syntaxprüfung erfolgreich: ${files.length} JavaScript-Dateien, ${existing.size} aktive Servermodule und ${htmlFiles.length} App-Oberfläche.`);
