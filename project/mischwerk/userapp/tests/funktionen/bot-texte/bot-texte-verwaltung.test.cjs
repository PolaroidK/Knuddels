// Bot-Texte: Rechte, Speichern und Grenzen der Verwaltung.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHarness, persistence } = require('../../hilfen/knuddels.cjs');
const key = 'mischwerk.channelTexts.v1';
const minutes = n => n * 60000;
function setup(store, options = {}) {
  const h = createHarness(store, options), owner = h.user(501, 'Otterchen', 'owner'), radio = h.open(owner);
  h.event(owner, radio, 'mw:openRadioTeam');
  return { h, owner, radio, team:owner.sessions.at(-1) };
}
function settings(f) {
  f.h.event(f.owner, f.team, 'mw:refresh');
  return f.team.events.findLast(e => e.type === 'mw:channelTexts.state')?.data;
}
let sequence = 0;
function save(f, changes = {}) {
  const current = settings(f);
  f.h.event(f.owner, f.team, 'mw:channelTexts.save', { requestId:'texts-' + (++sequence), view:'team', viewRevision:1,
    expectedRevision:current.revision, enabled:true, interval:20, texts:['Erster Text', '', 'Zweiter Text'], ...changes });
  return f.team.events.findLast(e => e.type === 'mw:result')?.data;
}
// Native Nachrichtenverarbeitung als Fixture; dies ist kein echter Smiley-/Clientnachweis.
const smileyCode = ':(nosmoking-happy-y):';
const smileyImage = '°>sm_fixture_nosmoking_happy_y.b.gif<°';
// Vom Diagnosescreenshot des Nutzers abgelesen; seine Ausgabe nennt exakt 111 Zeichen.
const reportedSmileyPath = 'sm_abo_24-03_nosmoking_yellow_happy...b.w_35.h_39.mx_1.pw_33.ph_39.gif';
const reportedSmileyMessage = '°>' + reportedSmileyPath + '<>--<>|/tb-show sid~smileyClick:21178<°';
function learnSmiley(f, code = smileyCode, image = smileyImage, user = f.owner) {
  f.h.app.onPrivateMessage({ getAuthor:() => user, getRawText:() => new String('smiley ' + code),
    getText:() => new String('smiley ' + image) });
}
test('Private Nachrichten schützen Berechtigung, Revision, Empfänger und Wiederholung', () => {
  const f=setup(), guest=f.h.user(710,'Testgast'), outsider=f.h.user(711,'Fremder'), radio=f.h.open(outsider);
  const rows=[{id:'info',enabled:true,trigger:'manual',variants:[{enabled:true,text:'Hallo {nick}'}]}];
  const saveData={requestId:'private-init',view:'team',viewRevision:1,expectedRevision:0,texts:rows};
  f.h.event(outsider,radio,'mw:channelTexts.privateSave',saveData); assert.equal(f.h.store.data['mischwerk.privateBotTexts.v1'],undefined);
  f.h.event(f.owner,f.team,'mw:channelTexts.privateSave',saveData); assert.equal(f.team.events.findLast(e=>e.type==='mw:result').data.ok,true);
  const data={requestId:'manual-probe',view:'team',viewRevision:1,expectedRevision:0,id:'info',nick:'Testgast'};
  f.h.event(f.owner,f.team,'mw:channelTexts.privateSend',data); assert.equal(f.team.events.findLast(e=>e.type==='mw:result').data.ok,false); assert.deepEqual(guest.messages,[]);
  data.expectedRevision=1; data.nick='Unbekannt'; f.h.event(f.owner,f.team,'mw:channelTexts.privateSend',data); assert.deepEqual(guest.messages,[]);
  data.nick='Testgast'; guest.online=false; f.h.event(f.owner,f.team,'mw:channelTexts.privateSend',data); assert.deepEqual(guest.messages,[]);
  guest.online=true; f.h.event(f.owner,f.team,'mw:channelTexts.privateSend',data); assert.deepEqual(guest.messages,['Hallo Testgast']);
  f.h.event(f.owner,f.team,'mw:channelTexts.privateSend',data); assert.deepEqual(guest.messages,['Hallo Testgast']);
  assert.equal(f.team.events.findLast(e=>e.type==='mw:result').data.ok,false);
});
test('Die gemeldeten 111 Zeichen des echten Smiley-Bildcodes werden mit allen Punkten unverändert übernommen', () => {
  assert.equal(reportedSmileyMessage.length, 111);
  const f = setup(), image = '°>' + reportedSmileyPath + '<°';
  assert.equal(save(f, {texts:['Rauchen bitte vor der Tür. ' + smileyCode]}).ok, true);
  const before = structuredClone(f.h.store.data[key]);
  learnSmiley(f, smileyCode, reportedSmileyMessage);
  assert.match(f.owner.messages.at(-1), /^Smiley gespeichert/);
  assert.deepEqual(f.h.store.data[key].smileys, [{code:smileyCode,image}]);
  assert.equal(f.h.store.data[key].nextAt, before.nextAt);
  assert.deepEqual(f.h.bot.messages, []);
  f.h.app.onShutdown();
  const restarted = setup(f.h.store);
  restarted.h.advance(minutes(20));
  assert.deepEqual(restarted.h.bot.messages, ['Rauchen bitte vor der Tür. ' + image]);
  assert.equal(settings(restarted).texts[0], 'Rauchen bitte vor der Tür. ' + smileyCode);
  assert.doesNotMatch(restarted.h.bot.messages[0], /tb-show|\\°/);
});
test('Nur aktuelle eigene Verwaltung des Channelinhabers darf speichern; alte Revisionen und Wiederholungen bleiben wirkungslos', () => {
  const f=setup(); const data={requestId:'save-once',view:'team',viewRevision:1,expectedRevision:0,enabled:true,interval:20,texts:['Privat']};
  f.h.event(f.owner,f.radio,'mw:channelTexts.save',data);assert.equal(f.h.store.data[key],undefined);
  for(const role of ['listener','manager','moderator']) {
    const user=f.h.user(600+sequence++,role,role),session=f.h.open(user);
    f.h.event(user,session,'mw:channelTexts.save',data);assert.equal(f.h.store.data[key],undefined);
    f.h.event(user,f.team,'mw:channelTexts.save',data);assert.equal(f.h.store.data[key],undefined);
  }
  f.h.event(f.owner,f.team,'mw:channelTexts.save',data);const before=structuredClone(f.h.store.data[key]);
  f.h.event(f.owner,f.team,'mw:channelTexts.save',data);assert.deepEqual(f.h.store.data[key],before);
  f.h.event(f.owner,f.team,'mw:channelTexts.save',{...data,expectedRevision:1,viewRevision:0});assert.deepEqual(f.h.store.data[key],before);
  f.owner.role='listener';f.h.event(f.owner,f.team,'mw:refresh');
  assert.equal(f.team.removed,true,'Rechteverlust schließt die geschützte Verwaltung');
  f.h.event(f.owner,f.team,'mw:channelTexts.save',{...data,expectedRevision:1});assert.deepEqual(f.h.store.data[key],before);
  f.team.remove();f.h.event(f.owner,f.team,'mw:channelTexts.save',data);assert.deepEqual(f.h.store.data[key],before);
});
test('Maximaler Verwaltungsentwurf bleibt auch mit voller Wunschregie, Thema und Team-Entwurf unter dem HTMLFile-Limit', () => {
  const f=setup();f.h.event(f.owner,f.radio,'mw:onAir',{});f.team.remove();
  for(let i=0;i<12;i++) {
    const user=i<3?f.owner:f.h.user(800+i,'Hörer '+i), session=i<3?f.radio:f.h.open(user);
    f.h.event(user,session,'mw:wish.submit',{text:'"'.repeat(300),submissionId:'payload-'+i});f.h.advance(121000);
  }
  f.h.event(f.owner,f.radio,'mw:setTopic',{topic:'"'.repeat(80),previousTopic:''});
  f.h.event(f.owner,f.radio,'mw:openRadioTeam');f.team=f.owner.sessions.at(-1);
  const draft={team:{nick:'"'.repeat(50),page:0},channelTexts:{selected:'texts',dirty:true,revision:0,
    form:{enabled:true,interval:20,texts:Array(6).fill('"'.repeat(300))}}};
  f.h.event(f.owner,f.team,'mw:overlay.dismiss',{state:draft,revision:1});
  f.h.event(f.owner,f.radio,'mw:openRadioTeam');const reopened=f.owner.sessions.at(-1);
  assert.equal(reopened.content.htmlFile.pageData.view,'team');
  assert.deepEqual(reopened.content.htmlFile.pageData.overlayState,draft);
  assert.equal('queueWindow' in reopened.content.htmlFile.pageData,false,'Verwaltung enthält keine Wunschregie');
  assert.ok(JSON.stringify(reopened.content.htmlFile.pageData).length<8500);
  f.h.event(f.owner,f.radio,'mw:onAir',{});f.h.event(f.owner,f.radio,'mw:setTopic',{topic:'"'.repeat(80)});
  const state=f.h.state(f.owner,reopened);assert.equal('queueWindow' in state,false);assert.equal(state.topic,'','Altes lokales Thema ist keine aktuelle Sendung');
  assert.equal('queueWindow' in f.h.state(f.owner,f.radio),false,'Keine Wunschregie in der Radioleiste');
});
