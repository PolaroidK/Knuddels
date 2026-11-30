'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..', 'tests');
function files(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? files(path.join(directory, entry.name)) : [path.join(directory, entry.name)]);
}
const tests = files(root).filter(file => file.endsWith('.test.js')).sort();
tests.forEach(file => require(file));
console.log(`Unit-, Vertrags- und Integrationstests erfolgreich: ${tests.length} Testmodule.`);
