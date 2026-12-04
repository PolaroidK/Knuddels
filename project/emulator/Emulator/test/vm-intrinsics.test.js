const assert = require('assert/strict');
const vm = require('vm');
const { fixture } = require('./runtime-fixture');
const first = fixture({ source: 'var App = {};' });
const second = fixture({ source: 'var App = {};' });
try {
    assert.equal(vm.runInContext('[] instanceof Array && /a/ instanceof RegExp && ({}) instanceof Object', first.context), true);
    assert.equal(vm.runInContext("'x°'.escapeKCode() === String('x°').escapeKCode()", first.context), true);
    vm.runInContext('Array.prototype.emulatorProbe = 42; String.prototype.emulatorProbe = 99;', first.context);
    assert.equal(vm.runInContext('Array.prototype.emulatorProbe', second.context), undefined);
    assert.equal(vm.runInContext('String.prototype.emulatorProbe', second.context), undefined);
    assert.equal(Array.prototype.emulatorProbe, undefined); assert.equal(String.prototype.emulatorProbe, undefined);
    assert.equal(vm.runInContext('JSON.parse("[]") instanceof Array', first.context), true);
    console.log('VM: Konstruktoren, String-Erweiterungen und getrennte Prototypen geprüft.');
} finally { first.cleanup(); second.cleanup(); }
