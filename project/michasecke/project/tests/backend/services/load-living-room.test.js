'use strict';
const assert=require('assert'),load=require('../support/load-service');
const run=load('load-living-room',{livingRoomActions:{},_getOnlineInteractionTargets:()=>[],_getTodayState:()=>({}),_loadRoomState:()=>({}),_projectLivingView:()=>({ready:true})});assert.strictEqual(run({}).eventType,'livingView');
