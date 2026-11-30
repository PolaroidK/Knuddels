'use strict';
const fs = require('fs');
const vm = require('vm');
const { runtimeToSource } = require('../../../tools/project-layout');

module.exports = function loadAppModule(relativePath, app, globals) {
  const context = Object.assign({ App: app, console, Date, JSON, Math, Object, String, Number, RegExp }, globals || {});
  vm.runInNewContext(fs.readFileSync(runtimeToSource(relativePath), 'utf8'), context, { filename: relativePath });
  return context.App;
};
