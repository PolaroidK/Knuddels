'use strict';
const assert=require('assert'),load=require('../support/load-use-case');let finished=0;
const run=load('register-user-leave',{_finishProfileAttendance:()=>finished++});run({});assert.strictEqual(finished,1);
