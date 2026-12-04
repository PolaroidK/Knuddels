const assert = require('assert');
const { normalizeClientType } = require('../runtime/clientPlatform');

assert.strictEqual(normalizeClientType('Android'), 'Android');
assert.strictEqual(normalizeClientType('IOS'), 'IOS');
assert.strictEqual(normalizeClientType('iOS'), 'IOS');
assert.strictEqual(normalizeClientType('MobileWeb'), 'MobileWeb');
assert.strictEqual(normalizeClientType('unknown'), 'Browser');
assert.strictEqual(normalizeClientType(null), 'Browser');
console.log('Client platform tests passed.');
