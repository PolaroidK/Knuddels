'use strict';
const assert=require('assert'),load=require('../support/load-service');
const run=load('load-achievements',{_achievementState:()=>({items:[]}),_projectAchievementsView:value=>value});assert.strictEqual(run({}).eventType,'achievementsView');
