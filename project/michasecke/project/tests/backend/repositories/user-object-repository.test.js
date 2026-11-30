'use strict';
const assert=require('assert'),load=require('../support/load-app-module');let stored={};
const user={getPersistence:()=>({getObject:(key,fallback)=>key in stored?stored[key]:fallback,setObject:(key,value)=>{stored[key]=value}})};
const App={_isPersistencePayloadWithinLimit:()=>true};load('server/repositories/user-object-repository.js',App);
assert.strictEqual(App._setUserObject(user,'profile',{points:2}),true);assert.strictEqual(App._getUserObject(user,'profile',{}).points,2);assert.strictEqual(App._getUserObject(user,'missing','fallback'),'fallback');
