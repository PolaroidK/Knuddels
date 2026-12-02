// Verwaltung (/mw admin): nur berechtigte Rollen.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHarness } = require('../../hilfen/knuddels.cjs');
function overlay(user) { return user.sessions.find(session => session.content.viewMode === 'Overlay'); }
test('Polaroid erhält die gesamte Konsole mit Verbindung, aber kein Inhaber- oder Wartungsrecht',()=>{
 const posts=[],h=createHarness(undefined,{serverMethods:{getExternalServerAccess:()=>({canAccessURL:()=>true,postURL:(url,data)=>posts.push({url,data})})}}),person=h.user(813,'Polaroid'),radio=h.open(person);h.app.chatCommands.mw(person,'admin');const session=overlay(person);
 assert.ok(session);assert.equal(h.runtime.canAdminister(person),false);assert.equal(h.runtime.canUseAdministration(person),true);
 assert.equal(h.state(person,session).user.canAdminister,true);
 h.event(person,session,'mw:androidSettings.status',{});assert.equal(session.events.at(-1).data.ok,true);
 h.event(person,session,'mw:androidSettings.save',{requestId:'polaroid-save',revision:0,syncSecret:'s'.repeat(64)});assert.equal(session.events.at(-1).data.ok,true);
 h.event(person,session,'mw:androidSettings.activate',{requestId:'polaroid-on',revision:1});assert.equal(session.events.at(-1).data.ok,true);assert.equal(posts.length,1);
 h.event(person,session,'mw:androidSettings.deactivate',{requestId:'polaroid-off',revision:2});assert.equal(session.events.at(-1).data.ok,true);
 h.event(person,session,'mw:channelTexts.save',{requestId:'polaroid-text',view:'team',viewRevision:1,expectedRevision:0,enabled:false,interval:20,texts:['Ein Bot-Text']});assert.equal(session.events.findLast(row=>row.type==='mw:result').data.ok,true);
 h.event(person,session,'mw:setTicker',{requestId:'polaroid-ticker',view:'team',viewRevision:1,expectedTickerRevision:0,text:'Lauftext',enabled:true,speed:48,direction:'left'});assert.equal(session.events.findLast(row=>row.type==='mw:result').data.ok,true);
 h.app.chatCommands.update(person,'');assert.equal(h.updateCalls.length,0);assert.equal(radio.removed,false);
 person.online=false;h.event(person,session,'mw:androidSettings.save',{requestId:'offline',revision:3,syncSecret:'x'.repeat(64)});
 assert.equal(h.store.data['mischwerk.android.private.v1'].syncSecret,'s'.repeat(64));
});
test('Konsolenfreigabe vertraut weder Clientnamen noch fremden oder geschlossenen Sitzungen',()=>{
 const h=createHarness(),person=h.user(71,'Hörer'),radio=h.open(person);h.event(person,radio,'mw:openRadioTeam',{nick:'Polaroid',canAdminister:true});assert.equal(overlay(person),undefined);
 for(const online of [true,false]){const h=createHarness(),p=h.user(72,'Polaroid');p.online=online;p.userType='bot';h.app.chatCommands.mw(p,'admin');assert.equal(overlay(p),undefined);}
 const p=h.user(73,'Polaroid');h.open(p);h.app.chatCommands.mw(p,'admin');const team=overlay(p);team.nativeClose(false);
 const before=JSON.stringify(h.store.data);h.event(p,team,'mw:display.save',{requestId:'closed',view:'team',viewRevision:1,expectedRevision:0,teamSignsEnabled:false,announcementsEnabled:true});assert.equal(JSON.stringify(h.store.data),before);
});
test('Verwaltungsbefehl braucht authentifizierten Otterchen, Inhaberrecht und Channelanwesenheit', () => {
  for (const [nick,role,online] of [['Otterchen','listener',true],['Otterchen','manager',true],['Otterchen','moderator',true],['Anderer Inhaber','owner',true],['Otterchen','owner',false]]) {
    const h = createHarness(), person = h.user(1,nick,role); person.online = online;
    h.app.chatCommands.mw(person,'admin');
    assert.equal(person.sessions.length,0); assert.equal(person.messages.length,1);
    assert.match(person.messages[0],/Channel|Otterchen/); assert.equal(h.bot.messages.length,0);
    if(online){const radio=h.open(person);assert.equal('showModerationButton' in h.state(person,radio).user,false,'Keine Moderationsfelder im Zustand');}
  }
});
