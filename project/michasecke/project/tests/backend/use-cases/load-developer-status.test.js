'use strict';
const assert=require('assert'),load=require('../support/load-use-case');
const run=load('load-developer-status',{_getChannelAccessStatus:()=>({allowed:true,actualChannelName:'michasecke',allowedChannelNames:['michasecke']})});assert.match(run({isAppDeveloper:()=>true}),/michasecke/i);
