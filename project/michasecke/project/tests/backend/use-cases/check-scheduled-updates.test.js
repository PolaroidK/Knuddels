'use strict';
const assert=require('assert'),load=require('../support/load-use-case');let reason='';
const run=load('check-scheduled-updates',{_inspectAppUpdates:value=>(reason=value,{status:'ok'})});
assert.strictEqual(run('interval').status,'ok');assert.strictEqual(reason,'interval');
