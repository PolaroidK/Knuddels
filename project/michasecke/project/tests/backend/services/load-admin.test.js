'use strict';
const assert=require('assert'),load=require('../support/load-service');
const run=load('load-admin',{_isMichaseckeAdmin:()=>false});assert.strictEqual(run({}).errorScope,'admin');
