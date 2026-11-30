'use strict';
const assert=require('assert'),load=require('../support/load-service');
const run=load('load-visitors',{_getVisitorList:()=>[],_getVisitorCount:()=>0,_projectVisitorsView:(list,count)=>({list,count})});assert.strictEqual(run({}).payload.count,0);
