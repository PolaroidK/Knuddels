'use strict';
const assert=require('assert'),load=require('../support/load-app-module');
let reason='';
const App={_mayRunMichaseckeUpdate:user=>user===true,_inspectAppUpdates:value=>(reason=value,{status:{message:'Aktuell'},publicMessage:'Neuer Stand',technicalLog:{level:'info',message:'Prüfung'}})};
const run=load('server/use-cases/run-michasecke-update-command.js',App)._runMichaseckeUpdateCommand;
assert.strictEqual(run.call(App,true).privateMessage,'Aktuell');assert.strictEqual(reason,'command');
assert.match(run.call(App,false).privateMessage,/MCMs/);
