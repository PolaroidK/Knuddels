const { removePath } = require('../runtime/removePath');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { AppRunner } = require('../runtime/appRunner');
const root = fs.mkdtempSync(path.join(os.tmpdir(),'onlymen-moments-'));
const appDirectory = process.env.EMULATOR_ONLYMEN_APP_DIR;
assert(appDirectory, 'OnlyMen-Integration benötigt den bewusst ausgewählten lokalen App-Build.');
const runner = new AppRunner(path.resolve(appDirectory),{appName:'correction-tests',botNick:'James'},{persistenceRoot:root});
const errors=[],publicMessages=[],privateMessages=[];
runner.eventHandler = new Proxy({}, {get:(_,key)=> (...args)=>{
 if(key==='onLog' && args[0]==='error') errors.push(args[1]);
 if(key==='onPublicMessage') publicMessages.push(args[1]);
 if(key==='onPrivateMessage') privateMessages.push(args);
}});
try {
 runner.start();
 assert.equal(vm.runInContext("'x°'.escapeKCode() === String('x°').escapeKCode()",runner.vmContext),true);
 assert.equal(vm.runInContext('[] instanceof Array && /a/ instanceof RegExp && ({}) instanceof Object',runner.vmContext),true);
 runner.userJoin('Sender','Male',25,false,'Browser',true);
 runner.userJoin('Target','Male',26,false,'Browser',true);
 const sender=runner.onlineUsers.get('Sender'), target=runner.onlineUsers.get('Target');
 const config=runner.vmContext.OM.config;
 function consent(u,extra){u.getPersistence().setObject(config.profileKey,Object.assign({hasAcceptedPrivacy:true,privacyNoticeVersion:config.privacyNoticeVersion,privacyAcceptedAt:Date.now(),allowMoments:true,showPhoto:false},extra));}
 function clear(){sender.getPersistence().setObject(config.momentPairCooldownKey,{});sender.getPersistence().setObject(config.momentHistoryKey,[]);}
 const sessionId = sender._sessions[0]._sessionId;
 runner.handleClientEvent('Sender',sessionId,'acceptPrivacy',{});
 const timestamp=sender.getPersistence().getObject(config.profileKey,{}).privacyAcceptedAt;
 for(let i=0;i<3;i++) {
  runner.handleClientEvent('Sender',sessionId,'saveProfile',{status:'Lust auf Nachrichten',customTags:'Bart, Sportlich'});
  const saved=sender.getPersistence().getObject(config.profileKey,{});
  assert.equal(saved.privacyAcceptedAt,timestamp);
  assert.equal(saved.privacyNoticeVersion,config.privacyNoticeVersion);
  assert.deepEqual(Array.from(saved.customTags),['Bart','Sportlich']);
  assert(runner.appPersistence.objects[config.presenceKey].some(p=>p.userId===sender.getUserId()));
 }
 consent(sender);
 runner.handleChatCommand('Sender','mag','Target');
 assert.equal(publicMessages.length,0,'Kein Moment ohne Ziel-Einwilligung');
 consent(target,{allowMoments:false});
 runner.handleChatCommand('Sender','mag','Target');
 assert.equal(publicMessages.length,0);
 consent(target);
 sender.hasProfilePhoto=target.hasProfilePhoto=()=>true;
 sender.getProfilePhoto=target.getProfilePhoto=()=> 'https://example.test/private-photo.jpg';
 for(const command of ['mag','liebt','grüßt']){
  clear();const before=publicMessages.length;
  runner.handleChatCommand('Sender',command,'Target');
  assert.equal(publicMessages.length,before+1,command);
  assert(!publicMessages.at(-1).includes('private-photo'),'Foto-Opt-out');
  runner.handleChatCommand('Sender',command,'Target');
  assert.equal(publicMessages.length,before+1,'Paar-Cooldown');
 }
 consent(sender,{showPhoto:true});consent(target,{showPhoto:true});clear();
 runner.handleChatCommand('Sender','mag','Target');
 assert(publicMessages.at(-1).includes('private-photo'));
 const before=publicMessages.length;
 target.getPersistence().setObject(config.profileKey,{});clear();
 runner.handleChatCommand('Sender','mag','Target');
 assert.equal(publicMessages.length,before,'Löschung verhindert Teilnahme');
 assert.equal(Object.keys(sender.getPersistence().getObject(config.momentPairCooldownKey,{})).length,0,'Ablehnung verbraucht keinen Cooldown');
 const butler=runner.vmContext.KnuddelsServer.getDefaultBotUser();
 runner.handleChatCommand('Sender','grüßt',butler.getNick());
 assert.equal(publicMessages.length,before+1,'Butler-Ausnahme');
 const count=publicMessages.length;
 clear();consent(target);
 sender.getPersistence().setObject(config.momentHistoryKey,Array(10).fill(Date.now()));
 runner.handleChatCommand('Sender','liebt','Target');
 assert.equal(publicMessages.length,count,'Stundenlimit');
 clear();consent(target,{privacyNoticeVersion:'old'});
 runner.handleChatCommand('Sender','liebt','Target');
 assert.equal(publicMessages.length,count,'Alte Ziel-Einwilligung');
 clear();consent(target);sender.getNick=()=> 'Sender°Sonderzeichen';
 runner.handleChatCommand('Sender','liebt','Target');
 assert(publicMessages.at(-1).includes('Sender\\°Sonderzeichen'));
 assert(!publicMessages.at(-1).includes('Sender°Sonderzeichen'));
 assert(privateMessages.length>0);
 assert.deepEqual(errors,[],'Emulator-Fehlerlogs');
} finally {runner.shutdown();removePath(root,{recursive:true,force:true});}
console.log('OnlyMen moment integration tests passed.');
