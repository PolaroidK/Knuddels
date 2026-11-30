'use strict';
const assert=require('assert'),load=require('../support/load-app-module');
const App={_cleanText:value=>String(value||''),_isRunningInAllowedChannel:()=>true};
load('server/infrastructure/admin-access-policy.js',App);
const user=(nick,mcm)=>({getNick:()=>nick,isChannelModerator:()=>mcm});
assert.strictEqual(App._mayRunMichaseckeUpdate(user('MCM',true)),true);
assert.strictEqual(App._mayRunMichaseckeUpdate(user('Chip und Chap',false)),true);
assert.strictEqual(App._mayRunMichaseckeUpdate(user('Chip',false)),false);
assert.strictEqual(App._mayRunMichaseckeUpdate(user('Gast',false)),false);
