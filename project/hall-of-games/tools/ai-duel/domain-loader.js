// Lädt ausschließlich backendseitige Domainmodule in einen isolierten Duel-Kontext.
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BACKEND = path.resolve(__dirname, '..', '..', 'src', 'backend');

function create(random, files, timeScale) {
  const math = Object.create(Math), clock = Object.create(Date), started = Date.now(), scale = Number(timeScale) > 0 ? Number(timeScale) : 1, context = { HOG: { core: {}, game: {} }, Date: clock, Math: math };
  clock.now = function () { return started + (Date.now() - started) / scale; };
  math.random = random;
  files.forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(BACKEND, file), 'utf8'), context, { filename: file }));
  return context;
}

module.exports = { create };
