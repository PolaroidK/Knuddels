const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {setup,request,plain,backend}=require('./netz-fixture'),{parsePage,createElement}=require('../../support/client-dom');
const client=path.resolve(__dirname,'../../../src/client');
function fixture(withSound = false) {
  const f=setup(),document=parsePage(fs.readFileSync(path.join(client,'games/knuddelnetz/index.html'),'utf8')),motions=[],sent=[],results=[];
  document.createElement=tag=>Object.assign(createElement(tag),{focus(){document.activeElement=this;}});
  let receive,error;
  const context={document,console,HogAssetUrl:p=>p,HogRuntimeActivity:{interval(){}},HogBoardResult:{create:()=>({show:m=>results.push(m),hide(){}})},
    HogResignConfirmation:{attach:()=>({reset(){}})},HogNetzMotion:{roll:(values,done)=>done(),play:(state,event,done)=>motions.push({event,done})},
    HogNetzTransport:{connect(){},onState:fn=>{receive=fn;},onError:fn=>{error=fn;},place:action=>{sent.push(action);return true;},ready:action=>{sent.push({...action,ready:true});return true;},resign:()=>true,replay:()=>true}};
  context.window=context;
  const sounds = withSound ? require('../../support/defeat-sound').attach(context, 'knuddelnetz', withSound) : [];vm.createContext(context);
  for(const name of ['NetzTiles','NetzGeometry','NetzPlacement','NetzRules'])vm.runInContext(fs.readFileSync(path.join(backend,'games/knuddelnetz/domain',name+'.js'),'utf8'),context);
  for(const file of ['app/hog-event-playback.js','games/knuddelnetz/app/netz-board.js','games/knuddelnetz/app/netz-view.js','games/knuddelnetz/app/netz-game.js'])vm.runInContext(fs.readFileSync(path.join(client,file),'utf8'),context,{filename:file});
  const send=()=>receive(plain(f.match.snapshot(f.game,'a')));send();
  return { sounds,...f,document,context,motions,sent,results,send,error,el:id=>document.getElementById(id),field:cell=>document.getElementById('board').querySelector('[data-field="'+cell+'"]')};
}
test('Der persönliche Sieg erklingt erst im sichtbaren Abschluss',async()=>{const f=fixture({lifecycle:true});f.match.resign('b');f.send();for(const motion of f.motions)motion.done();assert.equal(f.sounds.wins.length,1);});

test('Start und bestätigte Streckenteile sind vertont; der Schalter stoppt neue Aktionstöne',()=>{
  const f=fixture({lifecycle:true}),count=name=>f.sounds.all.filter(url=>url.includes('hog-'+name+'.wav')).length;
  assert.equal(count('game-start'),1);const a=f.game.players[0];f.match.place(a.id,request(f.game,a,f.rules.moves(a,f.game.dice,false)[0]));f.send();assert.equal(count('piece-place'),0);f.motions[0].done();assert.equal(count('piece-place'),1);
  f.sounds.setEnabled(false);const b=f.game.players[1];f.match.place(b.id,request(f.game,b,f.rules.moves(b,f.game.dice,false)[0]));f.send();f.motions[1].done();f.sounds.setEnabled(true);assert.equal(count('piece-place'),1);
  f.error({message:'Ungültiger Zug'});assert.equal(count('action-error'),1);
});

test('Niederlagenton folgt dem letzten Netzzug und dem bestätigten Ergebnis',()=>{
  const f=fixture(true),p=f.game.players[0];f.match.place(p.id,request(f.game,p,f.rules.moves(p,f.game.dice,false)[0]));f.send();
  f.match.resign('a');f.send();assert.equal(f.sounds.length,0);f.motions[0].done();assert.equal(f.sounds.length,0);
  f.motions[1].done();f.send();assert.equal(f.sounds.length,1);
});

function select(f,move) { f.document.querySelector('[data-source="'+move.source+'"]').onclick();for(let i=0;i<move.rotation;i++)f.el('rotate').onclick();if(move.mirrored)f.el('mirror').onclick();f.field(move.cell).onclick(); }
test('trennt Auswahl, Ausrichtung, Vorschau und Bestätigung und sperrt doppelte Aktionen',()=>{
  const f=fixture(),p=f.game.players[0],move=f.rules.moves(p,f.game.dice,false)[0];assert.equal(f.el('commit').disabled,true);assert.equal(f.el('status').textContent,'Runde 1 von 7 – setze 4 Streckenteile');
  select(f,move);assert.equal(f.el('commit').disabled,false);assert.match(f.el('status').textContent,/bestätige/);f.el('commit').onclick();f.el('commit').onclick();assert.equal(f.sent.length,1);assert.equal(f.sent[0].revision,0);
  assert.ok(f.el('board').querySelectorAll('button').every(b=>b.disabled));
});
test('zeigt eine ungültige Anschlusslage deutlich und erlaubt erst nach Korrektur das Setzen',()=>{
  const f=fixture();f.document.querySelector('[data-source="d0"]').onclick();f.field(24).onclick();assert.equal(f.el('commit').disabled,true);assert.match(f.el('status').textContent,/Verbinde/);
  const move=f.rules.moves(f.game.players[0],f.game.dice,false)[0];select(f,move);assert.equal(f.el('commit').disabled,false);f.error({message:'Veralteter Spielstand'});assert.equal(f.el('status').textContent,'Veralteter Spielstand');f.send();assert.equal(f.el('status').textContent,'Veralteter Spielstand');f.el('rotate').onclick();assert.notEqual(f.el('status').textContent,'Veralteter Spielstand');
});
test('reiht eigene und gegnerische Bewegungen ein und erhält eine lokale Auswahl bei fremden Updates',()=>{
  const f=fixture(),[a,b]=f.game.players,first=f.rules.moves(a,f.game.dice,false)[0];select(f,first);
  f.match.place(b.id,request(f.game,b,f.rules.moves(b,f.game.dice,false)[0]));f.send();assert.equal(f.motions.length,1);f.motions[0].done();assert.equal(f.el('commit').disabled,false);
  f.match.place(a.id,request(f.game,a,first));f.send();f.match.place(b.id,request(f.game,b,f.rules.moves(b,f.game.dice,false)[0]));f.send();assert.equal(f.motions.length,2);f.motions[1].done();assert.equal(f.motions.length,3);f.motions[2].done();assert.equal(f.el('selected-name').textContent,'Streckenteil wählen');
});
test('zeigt genau eine Brett-Ergebnisszene nach der letzten Bewegung und sperrt alle Züge',()=>{
  const f=fixture(),p=f.game.players[0];f.match.place(p.id,request(f.game,p,f.rules.moves(p,f.game.dice,false)[0]));f.send();f.match.resign('b');f.send();assert.equal(f.results.length,0);f.motions[0].done();assert.equal(f.results.length,0);f.motions[1].done();assert.equal(f.results.length,1);assert.equal(f.results[0].title,'Du gewinnst!');assert.equal(f.el('status').hidden,true);assert.equal(f.el('resign').hidden,true);assert.equal(f.el('replay').disabled,false);assert.ok(f.el('board').querySelectorAll('button').every(b=>b.disabled));f.send();assert.equal(f.results.length,1);
});
test('verwendet bei 49 Spielfeldern exakt dieselben relativen Koordinaten wie die Brett-PNG',()=>{
  const f=fixture();for(let cell=0;cell<49;cell++){const r=f.geometry.rect(cell),node=f.field(cell);assert.equal(node.style.left,r.left+'%');assert.equal(node.style.top,r.top+'%');assert.equal(node.style.width,r.size+'%');assert.equal(node.style.height,r.size+'%');assert.match(node.getAttribute('aria-label'),new RegExp(f.geometry.label(cell)));}
});

test('erhält den Fokus der Streckenwahl und navigiert das Brett mit Pfeiltasten',()=>{
  const f=fixture(),part=f.document.querySelector('[data-source="d0"]');f.document.activeElement=part;part.onclick();assert.equal(f.document.activeElement,part);
  const first=f.field(0);first.dispatch('keydown',{key:'ArrowRight',preventDefault(){}});assert.equal(f.document.activeElement,f.field(1));assert.equal(f.field(1).tabIndex,0);assert.equal(first.tabIndex,-1);
});

test('Streckenwürfel verwenden den gemeinsamen Wurfklang',()=>{
  let options;const context={document:{getElementById:()=>({}),querySelectorAll:()=>[]},HogDiceArena:{registerSet(){},roll(value){options=value;value.onDone();}}};context.window=context;
  vm.runInNewContext(fs.readFileSync(path.join(client,'games/knuddelnetz/app/netz-motion.js'),'utf8'),context);let done=false;context.HogNetzMotion.roll([1,2,3,4],()=>{done=true;});
  assert.equal(options.sound,true);assert.equal(done,true);
});
