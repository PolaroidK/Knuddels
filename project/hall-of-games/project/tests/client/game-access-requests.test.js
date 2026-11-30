const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { createElement } = require('../support/client-dom');
function setup(roles = {moderator:true,manager:true}) {
  const ids = {}, listeners = {}, sent = [], finished = [], begun = [], timers = [];
  for (const id of ['access-tabs','access-content','access-message','access-role','access-done','access-draft-status','access-scroll-hint']) { ids[id] = createElement('section'); }
  ids['access-content'].contains = target => !!target && target.closest('section') === ids['access-content'];
  const query = ids['access-content'].querySelectorAll;
  ids['access-content'].querySelectorAll = function (selector) { if (!selector.includes(',')) { return query(selector); } const result = []; function visit(node) { node.children.forEach(child => { if (selector.split(',').some(part => child.matches(part))) { result.push(child); } visit(child); }); } visit(this); return result; };
  Object.assign(ids['access-content'], { scrollTop:0, scrollHeight:300, clientHeight:200 });
  const context = { document:{createElement, getElementById:id=>ids[id], activeElement:null}, Client:{pageData:roles}, addEventListener:()=>{}, setTimeout:fn=>timers.push(fn), clearTimeout:()=>{}, HogAccessConfirm:()=>{}, HogClientTransport:{send:(type,data)=>{sent.push({type,data});return true;}, listen:(type,fn)=>{listeners[type]=fn;}}, HogAccessDrafts:{ capture:()=>{}, mount:()=>{}, begin:key=>begun.push(key), finish:(...args)=>finished.push(args), dirty:()=>true }, HogAccessViews:{render:(root,area,state,reports,tools)=>{root.textContent=''; const form=createElement('form');form.dataset.draft='example'; const input = Object.assign(createElement('textarea'), {value:'Dieser Entwurf bleibt erhalten.', type:'textarea', selectionStart:0, selectionEnd:0, focus(){context.document.activeElement=this;},setSelectionRange(start,end){this.selectionStart=start;this.selectionEnd=end;}}); form.appendChild(input); form.appendChild(tools.button('Speichern',()=>tools.send('hog:access:save-results',{templates:['Beispiel']}),'primary')); root.appendChild(form); context.tools=tools;}} };
  context.window=context;
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../../src/client/app/game-access.js'),'utf8'),context);
  function clickSave(){ids['access-content'].querySelector('button').dispatch('click');}
  return {context,ids,listeners,sent,finished,begun,timers,clickSave};
}

test('sperrt doppelte Anfragen und akzeptiert nur die zugehörige Serverbestätigung', () => {
  const v=setup(); v.clickSave(); v.clickSave();
  const mutations=()=>v.sent.filter(event=>event.type==='hog:access:save-results');
  assert.equal(mutations().length,1); assert.equal(v.finished.length,0); assert.deepEqual(v.begun,['example']);
  assert.match(v.ids['access-message'].textContent,/verarbeitet/); assert.equal(v.ids['access-content'].querySelector('button').disabled,true);
  v.listeners['hog:access:state']({message:'Fremde Antwort',actionResult:{requestId:'unrelated',ok:true}});
  assert.equal(v.finished.length,0); v.clickSave(); assert.equal(mutations().length,1);
  v.listeners['hog:access:state']({message:'Bestätigt',actionResult:{requestId:mutations()[0].data.requestId,ok:true}});
  assert.equal(v.finished.length,1); assert.deepEqual(v.finished[0],['example',true,'Bestätigt']); assert.equal(v.ids['access-message'].textContent,'Bestätigt');
});

test('stellt Transportfehler und ausbleibende Bestätigung niemals als Speicherung dar', () => {
  const v=setup(); v.clickSave(); v.timers[0]();
  assert.match(v.ids['access-message'].textContent,/keine Serverbestätigung/); assert.equal(v.finished.length,0);
  const request=v.sent.find(event=>event.type==='hog:access:save-results');
  v.listeners['hog:access:state']({message:'Serverfehler',actionResult:{requestId:request.data.requestId,ok:false}});
  assert.deepEqual(v.finished[0],['example',false,'Serverfehler']);
  v.context.HogClientTransport.send=()=>false; v.clickSave(); assert.equal(v.finished[1][1],false); assert.match(v.ids['access-message'].textContent,/nicht gesendet/);
});


test('zeigt nur die vom Server freigegebenen Navigationsumfänge', () => {
  for (const [roles, labels] of [
    [{moderator:true,manager:false},['Spiele','Betrieb','Inhalte']],
    [{moderator:true,manager:true,reserveManager:true},['Spiele','Betrieb','Inhalte','Partnerchannel','Saison','Reserven']],
    [{moderator:false,manager:false,reserveManager:true},['Reserven']],
    [{moderator:false,manager:true,reserveManager:false},[]]
  ]) {
    const v = setup(roles);
    assert.deepEqual(v.ids['access-tabs'].children.map(button=>button.textContent),labels);
  }
});


test('erhält Fokus, Auswahl und Scrollstand bei einer asynchronen Zustandsaktualisierung', () => {
  const v=setup(), root=v.ids['access-content'], input=root.querySelector('textarea');
  input.selectionStart=7;input.selectionEnd=14;input.focus();root.scrollTop=123;
  v.listeners['hog:access:state']({games:[{id:'new'}]});
  const replacement=root.querySelector('textarea');
  assert.notEqual(input,replacement);assert.equal(v.context.document.activeElement,replacement);
  assert.equal(replacement.selectionStart,7);assert.equal(replacement.selectionEnd,14);assert.equal(root.scrollTop,123);
});

test('behandelt eine vom Host geworfene Transportausnahme als gescheiterten Versand', () => {
  const v=setup(); v.context.HogClientTransport.send=()=>{throw new Error('Host nicht erreichbar');};
  assert.doesNotThrow(()=>v.clickSave());assert.equal(v.finished[0][1],false);
  assert.match(v.ids['access-message'].textContent,/nicht gesendet/);
});

test('lädt Partnerwerbung erst beim Öffnen des eigenen Reiters', () => {
  const v = setup();
  assert.equal(v.sent.some(event => event.data.section === 'partners'), false);
  v.ids['access-tabs'].children.find(button => button.textContent === 'Partnerchannel').dispatch('click');
  assert.equal(v.sent.at(-1).type, 'hog:access:load'); assert.equal(v.sent.at(-1).data.section, 'partners');
});

test('bestätigt manuellen Partnerwerbeversand ohne einen offenen Textentwurf als gespeichert zu markieren', () => {
  const v = setup();
  v.context.tools.send('hog:access:send-partner-ad');
  const request = v.sent.at(-1);
  assert.equal(v.begun.length, 0);
  v.listeners['hog:access:state']({ message: 'Partnerwerbung gesendet.', actionResult: { requestId: request.data.requestId, ok: true } });
  assert.equal(v.finished[0][0], null); assert.equal(v.context.HogAccessDrafts.dirty(), true);
});
