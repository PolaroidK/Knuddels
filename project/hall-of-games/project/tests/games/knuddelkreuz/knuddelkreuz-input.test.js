const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {parsePage}=require('../../support/client-dom');
const root=path.resolve(__dirname,'../../../src'),game='client/games/knuddelkreuz/';
async function settle(){for(let i=0;i<20;i++)await Promise.resolve();}
function fixture(count=2,faces=[2,3,1,1,1,1,1,4,2,2,2,2]){
  const backend={HOG:{game:{},core:{}}};
  for(const name of ['backend/core/HogDice',...['KnuddelkreuzRules','KnuddelkreuzParticipants','KnuddelkreuzMatch','KnuddelkreuzSnapshot'].map(n=>'backend/games/knuddelkreuz/domain/'+n)])vm.runInNewContext(fs.readFileSync(path.join(root,name+'.js'),'utf8'),backend);
  const rules=backend.HOG.game.createKnuddelkreuzRules(),match=backend.HOG.game.createKnuddelkreuzMatch(rules,()=>((faces.shift()||1)-1)/6),snapshot=backend.HOG.game.createKnuddelkreuzSnapshot(rules),current=match.start(Array.from({length:count},(_,i)=>({id:String(i+1),nick:'Spielperson '+(i+1)}))).game;
  const document=parsePage(fs.readFileSync(path.join(root,game,'index.html'),'utf8')),sent=[],rolls=[],victories=[];let receive,onError;
  const resign=document.getElementById('resign');resign.insertAdjacentElement=(where,node)=>resign.parentNode.appendChild(node);
  const context={document,Promise,Date,setInterval:()=>1,setTimeout:()=>1,clearTimeout(){},addEventListener(){},HogVictoryFireworks:{play:options=>victories.push(options)},
    HogDiceRoll:{show(){},play(values,render,done,options){render(values,true);rolls.push({values,render,done,options});}},
    HogCrossTransport:{connect(){},onState(fn){receive=fn;},onError(fn){onError=fn;}}};context.window=context;
  for(const action of ['roll','white','passWhite','colour','passColour','resign','replay'])context.HogCrossTransport[action]=(...args)=>{sent.push({action,args});return true;};
  for(const name of ['client/app/game-notice','client/app/hog-board-result','client/app/hog-resign-confirmation','client/app/hog-victory',...['knuddelkreuz-dice','knuddelkreuz-results','knuddelkreuz-sheet','knuddelkreuz-game'].map(n=>game+'app/'+n)])vm.runInNewContext(fs.readFileSync(path.join(root,name+'.js'),'utf8'),context);
  context.HogBoardResult.install(document);
  return {document,context,current,match,sent,rolls,victories,send(){receive(JSON.parse(JSON.stringify(snapshot(current,'1'))));},error(message){onError({message});},async land(){assert.ok(rolls.length);const roll=rolls.shift();roll.render(roll.values,false);roll.done();await settle();assert.equal(document.getElementById('resign').disabled,true);roll.options.onSettled();await settle();}};
}

test('Kreuzentscheidungen warten auf die Würfellandung und doppelte Uhrstände entsperren keine Anfrage',async()=>{
  const f=fixture();f.send();await settle();f.document.getElementById('roll').dispatch('click');f.send();f.document.getElementById('roll').dispatch('click');assert.equal(f.sent.length,1);
  f.match.roll('1');f.send();f.document.getElementById('pass').dispatch('click');assert.equal(f.sent.length,1);assert.match(f.document.getElementById('decision').textContent,/zur Ruhe/);
  await f.land();assert.match(f.document.getElementById('decision').textContent,/Weiße Summe 5/);assert.equal(f.document.getElementById('pass').disabled,false);
  const cross=f.document.querySelectorAll('button').find(e=>e.getAttribute('aria-label')==='Rot 5, kreuzen');cross.dispatch('click');assert.equal(f.sent.at(-1).action,'white');cross.dispatch('click');assert.equal(f.sent.length,2);
  f.error('Die Reihe ist geschlossen.');f.send();assert.equal(f.document.getElementById('decision').textContent,'Die Reihe ist geschlossen.');
});

test('schnelle Folge- und Abschlussstände überspringen weder eigenen noch gegnerischen Wurf',async()=>{
  const f=fixture();f.send();await settle();f.match.roll('1');f.send();f.match.passWhite('1');f.match.passWhite('2');f.send();f.match.passColour('1');f.send();f.match.roll('2');f.send();f.match.resign('2');f.send();
  assert.equal(f.rolls.length,1);assert.equal(f.document.getElementById('finish').hidden,true);await f.land();assert.equal(f.rolls.length,1);assert.equal(f.document.getElementById('finish').hidden,true);
  await f.land();assert.equal(f.document.getElementById('finish').hidden,false);assert.equal(f.document.getElementById('decision').textContent,'');assert.equal(f.victories.length,1);assert.equal(f.document.querySelectorAll('.hog-board-result').length,1);
  assert.equal(f.document.querySelector('.hog-board-result').parentNode.querySelector('#sheet-navigation'),null);
  f.send();await settle();assert.equal(f.victories.length,1);f.document.getElementById('play-again').dispatch('click');assert.equal(f.sent.at(-1).action,'replay');
});

test('gleiche weiße Würfel benötigen bei einem eindeutig gewählten Farbfeld keine doppelte Auswahl',async()=>{
  const f=fixture(2,[2,2,3,3,3,3]);f.send();await settle();f.match.roll('1');f.send();await f.land();f.match.passWhite('1');f.match.passWhite('2');f.send();await settle();
  const cross=f.document.querySelectorAll('button').find(e=>e.getAttribute('aria-label')==='Rot 5, kreuzen');cross.dispatch('click');assert.equal(f.sent.length,1);assert.deepEqual(f.sent[0],{action:'colour',args:['red',0]});
});

test('persönliche Aufgabe im Dreierduell zeigt ein gesperrtes Ergebnis während andere weiterspielen',async()=>{
  const f=fixture(3);f.send();await settle();f.match.resign('1');f.send();await settle();assert.notEqual(f.current.phase,'finished');assert.equal(f.document.getElementById('finish').hidden,false);assert.equal(f.document.getElementById('finish-title').textContent,'Du hast aufgegeben');assert.equal(f.victories.length,0);assert.equal(f.document.getElementById('resign').hidden,true);
});

test('ein tatsächlicher Punktegleichstand nennt keinen einzelnen Sieger',async()=>{
  const f=fixture();f.send();await settle();f.current.phase='colour';f.current.turn='1';f.current.players[1].sheet.misses=1;f.current.lockedRows={red:'1',yellow:'2'};f.match.passColour('1');f.send();await settle();
  assert.equal(f.document.getElementById('finish-title').textContent,'Unentschieden');assert.match(f.document.getElementById('finish-detail').textContent,/Gleichstand/);
});

test('ein regulärer alleiniger Kreuzsieg nutzt den gemeinsamen Siegvertrag mit den Blattpunkten',async()=>{
  const f=fixture();f.send();await settle();f.current.phase='colour';f.current.turn='2';f.current.players[0].sheet.rows.red=[5];f.current.lockedRows={red:'1',yellow:'2'};f.match.passColour('2');f.send();await settle();
  assert.equal(f.document.getElementById('finish-title').textContent,'Du gewinnst!');assert.equal(f.victories.length,1);assert.equal(f.victories[0].container.classList.contains('hog-board-result'),true);
});

test('alle 44 Trefferflächen übernehmen die wirklichen Zahlenzentren der beiden Druckgrafiken',async()=>{
  const f=fixture();f.send();await settle();const rows=f.document.getElementById('rows').children;
  for(const filename of ['wide','mobile']){
    const svg=fs.readFileSync(path.join(root,game,'assets/knuddelkreuz-scorecard-'+filename+'-v2.svg'),'utf8'),centres=[...svg.matchAll(/<circle cx="(\d+)" cy="(\d+)" r="28"/g)].slice(0,44);
    assert.equal(centres.length,44);
    rows.forEach((row,rowIndex)=>row.querySelectorAll('button').forEach((button,column)=>assert.equal(parseFloat(button.style.left)*16,Number(centres[rowIndex*11+column][1]))));
  }
});
