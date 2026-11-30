'use strict';
const assert=require('assert'),load=require('../support/load-use-case');
const app={_cleanText:v=>String(v||''),_getGuestbook:()=>[{id:'1'}],_userId:()=> '2',_isMichaseckeAdmin:()=>false,_isGuestbookDeleteAllowed:()=>false};
assert.match(load('delete-guestbook-entry',app)({}, {id:'1'}).message,/Verfasser/);
