'use strict';
const assert=require('assert'),load=require('../support/load-service');
const run=load('load-today',{_getTodayState:()=>({day:'heute'}),_projectTodayView:value=>value});assert.strictEqual(run({}).payload.day,'heute');
