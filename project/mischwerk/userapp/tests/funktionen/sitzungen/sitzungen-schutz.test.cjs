// Sitzungsschutz: nur authentifizierte, aktuelle Sitzungen dürfen Aktionen auslösen.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHarness, persistence } = require('../../hilfen/knuddels.cjs');
const wish = { text: 'Lieblingsband – Unser Song · Für den Channel' };
function fixture(active=true) {
 const f=require('../../hilfen/zentrale.fixture.cjs').setup();if(active)f.finish();
 const h=f.h,listener=h.user(1,'Musikfreund'),owner=h.user(2,'Otterchen','owner');
 return {...f,h,listener,owner,ls:h.open(listener),os:h.open(owner)};
}
test('Authentifizierte Sitzungsprüfung erhält den bewährten Uservergleich auch bei neuen Plattformwrappern',()=>{
  const {h,owner,os,listener}=fixture(),content=os.content,getSessions=content.getSessions;
  content.getSessions=()=>getSessions.call(content).map(active=>({getUser:()=>active.getUser(),getOpenTimestamp:()=>active.getOpenTimestamp()}));
  assert.equal(h.event(owner,os,'mw:refresh').some(e=>e.type==='mw:state'),true);
  assert.equal(h.event(listener,os,'mw:refresh').length,0);
  content.getSessions=getSessions;
});
test('Eine geschlossene nicht-null Sitzung darf keine weiteren Aktionen ausführen', () => {
  const { h, listener, ls } = fixture(); ls.remove();
  assert.deepEqual(h.event(listener, ls, 'mw:wish.submit', wish), []);
});
test('Doppelte automatische Start-/Beitrittsereignisse erhalten dieselbe Radioleiste', () => {
  const h = createHarness(); const user = h.user(9, 'Hörer');
  h.app.onUserJoined(user);
  const first = user.sessions[0], contentCount = h.contents.length;
  h.app.onAppStart(); h.app.onUserJoined(user); h.app.onUserJoined(user);
  assert.equal(user.sessions[0], first);
  assert.equal(first.removed, false);
  assert.equal(h.contents.length, contentCount, 'Kein zweites HTMLFile/AppContent erzeugen');
  first.remove(); h.app.onUserJoined(user);
  assert.equal(user.sessions.length, 1); assert.notEqual(user.sessions[0], first, 'Geschlossene Leiste wird neu geoeffnet');
});
test('Eine native Overlayseite nimmt keine Daten eines anderen Bereichs an',()=>{
 const {h,owner,os}=fixture();let factory;vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../../../app/www/js/core/model.js'),'utf8'),{MischWerkUI:{define(name,value){factory=value;}},document:{documentElement:{setAttribute(){}}}});const model=factory({bridge:{pageData:{view:'team'}},signals:{emit(){}}}),base=h.state(owner,os);model.receive({...base,revision:10,view:'team'});model.receive({...base,revision:11,view:'wishes'});assert.equal(model.current().view,'team');model.receive({...base,revision:9,view:'team'});assert.equal(model.current().revision,10);assert.equal('setView' in model,false);
});
test('Geschlossene Sitzung darf keine Events über eine andere aktive Sitzung desselben Inhalts einschleusen',()=>{
 const h=createHarness(),owner=h.user(1,'Otterchen','owner'),radio=h.open(owner);
 const current=owner.sendAppContent(radio.content);assert.equal(radio.removed,true);
 const before=h.state(owner,current).wishPositions.total;
 h.event(owner,radio,'mw:wish.submit',{submissionId:'closed-session-input',text:'Verspäteter geschlossener Sender'});
 assert.equal(h.state(owner,current).wishPositions.total,before);
});
