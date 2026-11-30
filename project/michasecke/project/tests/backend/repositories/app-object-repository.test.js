'use strict';
const assert=require('assert'),load=require('../support/load-app-module');let stored={};
const App={_isPersistencePayloadWithinLimit:value=>value!=='too-large'};
load('server/repositories/app-object-repository.js',App,{KnuddelsServer:{getPersistence:()=>({getObject:(key,fallback)=>key in stored?stored[key]:fallback,setObject:(key,value)=>{stored[key]=value}})}});
assert.strictEqual(App._setAppObject('ok',{value:1}),true);assert.strictEqual(App._getAppObject('ok',{}).value,1);assert.strictEqual(App._setAppObject('bad','too-large'),false);
