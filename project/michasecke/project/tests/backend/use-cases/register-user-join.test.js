'use strict';
const assert=require('assert'),load=require('../support/load-use-case');let visits=0;
const app={_recordVisit:()=>visits++,_startProfileAttendance:()=>{},_panelViews:{},_userId:()=> '1',_getChannelTheme:()=>({}),_projectPanelBootstrap:()=>({}),settings:{greeting:'Hallo'}};
assert.strictEqual(load('register-user-join',app)({}).refreshPanels,true);assert.strictEqual(visits,1);
