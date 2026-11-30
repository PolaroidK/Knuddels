'use strict';
const assert=require('assert'),load=require('../support/load-app-module');let event=null;
const App={clientErrorEvents:{guestbook:'guestbookError'},_sendSessionEvent:(session,type,data)=>(event={type,data},true)};
load('server/transport/use-case-response-sender.js',App);assert.strictEqual(App._sendUseCaseResponse({}, {errorScope:'guestbook',message:'Nein'}),true);assert.strictEqual(event.type,'guestbookError');assert.strictEqual(event.data.message,'Nein');
