'use strict';
const assert=require('assert'),load=require('../support/load-use-case');
const run=load('create-guestbook-entry',{settings:{features:{guestbook:false}}});assert.strictEqual(run({},{}).errorScope,'guestbook');
