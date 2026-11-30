'use strict';
const assert=require('assert'),load=require('../support/load-service');
const run=load('load-guestbook',{_getGuestbook:()=>[],_projectGuestbookView:value=>({entries:value})});assert.strictEqual(run().payload.entries.length,0);
