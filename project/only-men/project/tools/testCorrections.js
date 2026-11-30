const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '../src/backend');
const c = vm.createContext({ console });
['core/OnlyMenNamespace.js','application/OnlyMenProfileService.js','core/OnlyMenEventRouter.js','application/OnlyMenMomentService.js','application/OnlyMenReportService.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),c));
const OM = c.OM;
let stored = {}, visible;
const user = { getNick:()=> 'Nick°Test', getUserId:()=>1, hasProfilePhoto:()=>true, getProfilePhoto:()=> 'https://example.test/photo.jpg', sendPrivateMessage:()=>{} };
const repository = {load:()=>stored,save:(_,p)=>{stored=p;},remove:()=>{stored={};}};
const service = OM.service.createProfileService(repository,{update:(_,p)=>{visible=p;},remove:()=>{}},{blockedWord:t=>t==='bad'?'bad':''});
service.acceptPrivacy(user);
const acceptedAt=stored.privacyAcceptedAt;
const data={status:'Lust auf Nachrichten',customTags:'Bart, Sportlich',tags:['Bär']};
for(let i=0;i<3;i++){
 const result=service.save(user,data);
 assert.equal(result.saved,true);
 assert.equal(result.profile.hasAcceptedPrivacy,true,'Speichern muss Einwilligung erhalten');
 assert.equal(stored.privacyAcceptedAt,acceptedAt);
 assert.equal(visible.hasAcceptedPrivacy,true);
 assert.deepEqual(Array.from(result.profile.customTags),['Bart','Sportlich']);
 assert.deepEqual(Array.from(result.profile.tags),['Bär','Bart','Sportlich']);
}
stored.customTags=[' Bart ','Bart','','Sportlich','Dritter','Vierter'];
assert.deepEqual(Array.from(service.get(user).customTags),['Bart','Sportlich','Dritter']);
stored.customTags='Bart, Sportlich';
assert.equal(service.get(user).customTags.length,2);
const restarted=OM.service.createProfileService(repository,{update:()=>{}});
assert.equal(restarted.hasAcceptedPrivacy(user),true);
stored.privacyNoticeVersion='old';
assert.equal(service.save(user,data).saved,false);
service.save(user,{status:'Nur schauen',hasAcceptedPrivacy:true});
assert.equal(service.hasAcceptedPrivacy(user),false);
assert.equal(stored.privacyNoticeVersion,'old');
service.remove(user);
assert.equal(service.hasAcceptedPrivacy(user),false);
service.acceptPrivacy(user);
assert.equal(service.hasAcceptedPrivacy(user),true);
let navigation=0,events=[];
const router=OM.core.createEventRouter(service,{broadcastProfiles:()=>[],updateOwnProfile:()=>{},openProfilePreferences:()=>navigation++,openProfileEditor:()=>navigation++},{},{},{},{isAllowed:()=>true});
for(const type of ['saveProfileAndOpenPreferences','saveProfileAndOpenEditor']){
 router(user,type,{alias:'bad',status:'Nur schauen'},{sendEvent:(t,d)=>events.push([t,d])});
 assert.equal(navigation,0);
 assert.equal(events.at(-1)[1].saved,false);
 router(user,type,{alias:'ok',status:'Nur schauen'},{sendEvent:()=>{}});
 navigation--;
 assert.equal(navigation,0);
}
console.log('Correction profile/router regressions passed.');
// Vertrauliche Meldungen dürfen auch zitierte gesperrte Wörter enthalten.
let reports=[],cooldowns=0,notice='';
c.KnuddelsServer={getChannel:()=>({getChannelConfiguration:()=>({getChannelRights:()=>({getChannelOwners:()=>[],getChannelModerators:()=>[]})}),getOnlineUsers:()=>[]})};
c.UserType={Human:'human'};
const reporting=OM.service.createReportService({loadReports:()=>reports,saveReports:r=>{reports=r;}},{reportCooldown:()=>0,setReportCooldown:()=>cooldowns++},{blockedWord:()=> 'bad'});
const session={sendEvent:(_,d)=>{notice=d.message;}};
reporting.submit(user,{subject:'s'.repeat(48),reason:'bad '+ 'r'.repeat(496)},session);
assert.equal(reports.length,1);
assert.equal(reports[0].reason.length,500);
assert.equal(cooldowns,1);
reporting.submit(user,{subject:'s'.repeat(49),reason:'reason'},session);
reporting.submit(user,{subject:'s',reason:'r'.repeat(501)},session);
assert.equal(reports.length,1);
assert.equal(cooldowns,1);
assert.match(notice,/48.*500/);
// Controller: Fehler erhalten Eingaben, entsperren beide Aktionen und zeigen den Grund.
for(const preferences of [false,true]) {
 const events={}, elements={}, calls=[];
 const renderer={editorData:()=>({}),preferences:()=>({}),render:()=>calls.push('render'),setSaving:x=>calls.push(['saving',x]),setPreferencesOpening:x=>calls.push(['opening',x]),setEditorOpening:x=>calls.push(['opening',x]),notice:x=>calls.push(x),installChoiceUpdates:()=>{}};
 const state={current:()=>({}),replace:()=>calls.push('replace'),profileData:x=>x};
 const client=vm.createContext({window:{OnlyMenProfileDeletion:{install:()=>{}},OnlyMenProfileState:{create:()=>state},OnlyMenProfilePreferencesState:{create:()=>state},OnlyMenProfileRenderer:{create:()=>renderer},OnlyMenProfilePreferencesRenderer:{create:()=>renderer}},document:{getElementById:id=>elements[id]||(elements[id]={})},Client:{pageData:{},sendEvent:()=>{},addEventListener:(t,f)=>{events[t]=f;}}});
 const file=preferences?'only-men-profile-preferences-controller.js':'only-men-profile-controller.js';
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/client/app',file),'utf8'),client);
 calls.length=0;
 events.profileSaved({data:{saved:false,profile:{},message:'Abgelehnt'}});
 assert(!calls.includes('render'));assert(!calls.includes('replace'));
 assert(calls.some(x=>Array.isArray(x)&&x[0]==='opening'&&x[1]===false));
 assert(calls.includes('Abgelehnt'));
 events.profileSaved({data:{saved:true,profile:{},message:'Gespeichert'}});
 assert(calls.includes('render'));
}
console.log('Correction report/client regressions passed.');
