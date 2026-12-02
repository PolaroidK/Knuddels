'use strict';
// Lädt Backend-Quelldateien wie die Knuddels-Laufzeit in einen eigenen vm-Kontext, ohne Build.
// Pfade gelten relativ zu src/backend, etwa 'application/use-cases/save-settings.js'.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const BACKEND = path.resolve(__dirname, '..', '..', 'src', 'backend');

function loadAppModule(file, app = {}, globals = {}) {
  const context = Object.assign({ App: app, console, Date, JSON, Math, Object, String, Number, RegExp }, globals);
  vm.runInNewContext(fs.readFileSync(path.join(BACKEND, file), 'utf8'), context, { filename: file });
  return context.App;
}

// Lädt ein Modul mit genau einer neuen Funktion (Use Case oder Query-Service) und gibt sie gebunden zurück.
function loadSingle(file, app) {
  const before = new Set(Object.keys(app));
  loadAppModule(file, app);
  const added = Object.keys(app).filter(name => !before.has(name) && typeof app[name] === 'function');
  assert.equal(added.length, 1, `${file} muss genau eine Funktion bereitstellen.`);
  return app[added[0]].bind(app);
}

module.exports = { BACKEND, loadAppModule, loadSingle };
