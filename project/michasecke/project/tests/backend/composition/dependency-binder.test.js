'use strict';

const assert = require('assert');
const load = require('../support/load-app-module');

const App = {
  dependencyDeclarations: {
    _sum: ['value'],
    _replaceValue: ['value']
  },
  value: 7,
  _sum: function(addend) { return this.value + addend; },
  _replaceValue: function(value) { this.value = value; }
};

load('server/composition/dependency-binder.js', App);
assert.strictEqual(App._sum(5), 12);
App._replaceValue(11);
assert.strictEqual(App.value, 11);
assert.strictEqual(App._sum(1), 12);
