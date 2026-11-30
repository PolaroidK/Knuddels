'use strict';
const assert=require('assert'),load=require('../support/load-use-case');
const app={_loadMichaseckeSettings:()=>({}),_isRunningInAllowedChannel:()=>false,_getRunningChannelName:()=>'/falsch'};
const result=load('start-application',app)();assert.strictEqual(result.blocked,true);assert.strictEqual(app._channelStartupBlocked,true);
