'use strict';
const assert=require('assert'),load=require('../support/load-use-case');
const run=load('save-settings',{_isMichaseckeAdmin:()=>false});assert.strictEqual(run({},{}).errorScope,'admin');
