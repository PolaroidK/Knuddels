'use strict';
const assert=require('assert'),load=require('../support/load-use-case');
const run=load('run-auto-update',{_isMichaseckeAdmin:()=>false});assert.strictEqual(run({}).errorScope,'admin');
