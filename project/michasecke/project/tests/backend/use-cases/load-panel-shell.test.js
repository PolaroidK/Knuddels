'use strict';
const assert=require('assert'),load=require('../support/load-use-case');
const app={_getProfile:()=>({}),_loadUserNumber:()=>0,_userNick:()=> 'Alex',_userId:()=> '1',_isMichaseckeAdmin:()=>false,_projectPanelShell:model=>model,persistenceKeys:{profilePoints:'p',profileMinutes:'m'},settings:{}};
assert.strictEqual(load('load-panel-shell',app)({}).payload.shell.nick,'Alex');
