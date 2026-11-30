'use strict';
const assert=require('assert'),load=require('../support/load-app-module');let saved=null;
const App={persistenceKeys:{guestbook:'guestbook'},_getAppObject:()=>[{id:'one'}],_setAppObject:(key,value)=>(saved={key,value},true)};
load('server/repositories/guestbook-repository.js',App);assert.strictEqual(App._getGuestbook()[0].id,'one');assert.strictEqual(App._saveGuestbook([{id:'two'}]),true);assert.strictEqual(saved.key,'guestbook');
