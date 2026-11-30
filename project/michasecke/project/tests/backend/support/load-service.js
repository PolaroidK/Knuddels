'use strict';

const assert = require('assert');
const load = require('./load-app-module');

module.exports = function loadService(fileName, app) {
  const before = new Set(Object.keys(app));
  load(`server/services/${fileName}.js`, app);
  const methods = Object.keys(app).filter(name => !before.has(name) && typeof app[name] === 'function');
  assert.strictEqual(methods.length, 1, `${fileName} muss genau einen aufrufbaren Query-Service exportieren.`);
  return app[methods[0]].bind(app);
};
