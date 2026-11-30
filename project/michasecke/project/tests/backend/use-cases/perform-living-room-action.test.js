'use strict';
const assert=require('assert'),load=require('../support/load-use-case');
const run=load('perform-living-room-action',{settings:{features:{interactions:true}},livingRoomActions:{},_cleanText:v=>String(v||'')});assert.strictEqual(run(null,{}).errorScope,'action');
