'use strict';
const assert=require('assert'),load=require('../support/load-app-module');let publicMessage='',log='';
const App={settings:{features:{channelMessages:true}},_sendPublicMessage:value=>publicMessage=value,_logAutoUpdate:(level,value)=>log=level+':'+value};
load('server/transport/scheduled-update-result-sender.js',App);assert.strictEqual(App._sendScheduledUpdateResult({publicMessage:'Update',technicalLog:{level:'info',message:'fertig'}}),true);assert.strictEqual(publicMessage,'Update');assert.strictEqual(log,'info:fertig');
