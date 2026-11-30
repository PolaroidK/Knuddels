'use strict';
const assert=require('assert'),load=require('../support/load-use-case');
const run=load('load-guestbook-page',{_isHumanUser:()=>false});assert.strictEqual(run(null,{}),null);
