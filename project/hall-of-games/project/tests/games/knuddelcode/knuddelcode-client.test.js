const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {parsePage}=require('../../support/client-dom');
const root=path.resolve(__dirname,'../../../src'),game='client/games/knuddelcode/';
const own=['red','orange','yellow','green'],opponent=['blue','purple','green','yellow'];
async function settle(){for(let i=0;i<16;i++)await Promise.resolve();}
function fixture(mode,withSound=false){
  const backend={HOG:{core:{},game:{}}};
  for(const name of ['backend/core/HogRandom','backend/core/HogAiLevels','backend/core/HogComputerNames',...['KnuddelcodeRules','KnuddelcodeComputer','KnuddelcodeSnapshot','KnuddelcodeMatch'].map(n=>'backend/games/knuddelcode/domain/'+n)])vm.runInNewContext(fs.readFileSync(path.join(root,name+'.js'),'utf8'),backend);
  const match=backend.HOG.game.createKnuddelcodeMatch(),current=mode?match.startComputer({id:1,nick:'PremiumTestMitLangemNick'},{mode,level:'Schwer'}).game:match.start([{id:1,nick:'PremiumTestMitLangemNick'},{id:2,nick:'GegenüberMitLangemNamen'}]).game;
  if(!mode){match.setSecret(1,own);match.setSecret(2,opponent);}
  const document=parsePage(fs.readFileSync(path.join(root,game,'index.html'),'utf8')),sent=[],frames=new Map(),effects=[];let receive,onError,serial=0,now=0;
  document.hidden=false;document.visibilityState='visible';const resign=document.getElementById('resign');resign.insertAdjacentElement=(where,node)=>resign.parentNode.appendChild(node);
  const context={document,Promise,Date,setTimeout:()=>1,clearTimeout(){},ResizeObserver:class{constructor(work){this.work=work;context.boardResize=this;}observe(element){this.element=element;}},requestAnimationFrame(work){frames.set(++serial,work);return serial;},cancelAnimationFrame(id){frames.delete(id);},HogVictoryFireworks:{play:options=>effects.push(options)},HogKnuddelcodeTransport:{connect(){},onState(fn){receive=fn;},onError(fn){onError=fn;}}};context.window=context;
  const sounds=withSound?require('../../support/defeat-sound').attach(context,'knuddelcode',withSound):[];
  for(const action of ['setSecret','guess','resign','replay'])context.HogKnuddelcodeTransport[action]=(...args)=>{sent.push({action,args:JSON.parse(JSON.stringify(args))});return true;};
  for(const name of ['client/app/game-notice','client/app/hog-board-result','client/app/hog-runtime-activity','client/app/hog-resign-confirmation','client/app/hog-victory',...['knuddelcode-board','knuddelcode-view','knuddelcode-game'].map(n=>game+'app/'+n)])vm.runInNewContext(fs.readFileSync(path.join(root,name+'.js'),'utf8'),context);
  function click(label){const button=document.querySelectorAll('button').find(node=>node.getAttribute('aria-label')===label);assert.ok(button,label);button.dispatch('click');}
  function tick(){now+=50;const work=[...frames.values()];frames.clear();work.forEach(fn=>fn(now));}
  return {sounds,document,context,match,current,sent,frames,effects,click,tick,send(packet=match.snapshot(current,1)){receive(JSON.parse(JSON.stringify(packet)));},error(message){onError({message});},pick(colours){colours.forEach(colour=>click(context.HogCodeBoard.names[colour]+' wählen'));},async land(){assert.ok(frames.size);for(let i=0;i<22;i++)tick();await settle();}};
}
test('Start und gesetzte Versuche sind vertont; ein beim Abschalten wartender Versuch bleibt still',async()=>{
  const f=fixture(undefined,{lifecycle:true}),count=name=>f.sounds.all.filter(url=>url.includes('hog-'+name+'.wav')).length;f.send();await settle();assert.equal(count('game-start'),1);
  f.match.guess(1,['blue','green','purple','red']);f.send();assert.equal(count('piece-place'),0);f.sounds.setEnabled(false);f.sounds.setEnabled(true);await f.land();assert.equal(count('piece-place'),0);
  f.match.guess(1,['red','red','red','red']);f.send();await f.land();assert.equal(count('piece-place'),1);f.error('Ungültiger Versuch');assert.equal(count('action-error'),1);
});

test('Niederlagenton wartet auf das vollständige Versuchsfeedback',async()=>{
  const f=fixture(undefined,true);f.send();await settle();
  f.match.guess(1,['blue','green','purple','red']);f.send();f.match.resign(1);f.send();
  assert.equal(f.sounds.length,0);await f.land();f.send();await settle();assert.equal(f.sounds.length,1);
});

function draft(f){return f.document.querySelector('.current').querySelectorAll('img').map(image=>image.alt);}

test('Gegnerstände erhalten die eigene Auswahl; ein doppelter Farbknuddel wird an der gewählten Stelle entfernt',async()=>{
  const f=fixture();f.send();await settle();f.pick(['red','blue']);f.match.guess(2,['red','red','red','red']);f.send();await settle();assert.deepEqual(draft(f),['Rot','Blau']);
  f.pick(['red','green']);f.click('Rot an Stelle 3 entfernen');assert.deepEqual(draft(f),['Rot','Blau','Grün']);assert.equal(f.document.getElementById('submit-code').disabled,true);
});

test('Anfragen bleiben trotz doppeltem oder fremdem Status gesperrt und Fehler bleiben bis zur neuen Eingabe sichtbar',async()=>{
  const f=fixture();f.send();f.pick(['red','red','red','red']);f.document.getElementById('submit-code').dispatch('click');f.send();f.document.getElementById('submit-code').dispatch('click');assert.equal(f.sent.length,1);
  f.match.guess(2,['red','red','red','red']);f.send();await settle();f.document.getElementById('submit-code').dispatch('click');assert.equal(f.sent.length,1);assert.equal(f.document.getElementById('submit-code').disabled,true);
  f.error('Dieser Versuch wurde abgewiesen.');f.send();assert.equal(f.document.getElementById('status').textContent,'Dieser Versuch wurde abgewiesen.');f.document.getElementById('clear-code').dispatch('click');assert.match(f.document.getElementById('status').textContent,/Vier Knuddel/);
});

test('Feedback und das einmalige Finale warten auf die wirkliche Figurenlandung',async()=>{
  const f=fixture();f.send();f.match.guess(1,['blue','green','purple','red']);f.send();const feedback=f.document.querySelector('.feedback');assert.equal(feedback.getAttribute('aria-hidden'),'true');assert.equal(f.document.getElementById('submit-code').disabled,true);
  f.match.resign(2);f.send();assert.equal(f.document.getElementById('secret').hidden,true);await f.land();
  assert.equal(f.document.getElementById('secret').hidden,false);assert.equal(f.document.getElementById('status').textContent,'');assert.equal(f.document.querySelectorAll('.hog-board-result').length,1);assert.equal(f.effects.length,1);
  assert.equal(f.document.querySelector('.feedback').getAttribute('aria-label'),'1 richtig platziert, 2 richtige Farbe am falschen Platz');
  f.send();await settle();assert.equal(f.effects.length,1);f.document.getElementById('play-again').dispatch('click');assert.equal(f.sent.at(-1).action,'replay');
});

test('Figurenbewegung pausiert im Hintergrund und beendet sich nach der Rückkehr vollständig',async()=>{
  const f=fixture();f.send();f.match.guess(1,['red','red','red','red']);f.send();f.tick();f.tick();
  const image=f.document.querySelector('.guess-row').querySelector('img'),before=image.style.transform;f.document.hidden=true;f.document.visibilityState='hidden';f.document.dispatch('visibilitychange');for(let i=0;i<20;i++)f.tick();assert.equal(image.style.transform,before);assert.equal(f.document.getElementById('resign').disabled,true);
  f.document.hidden=false;f.document.visibilityState='visible';f.document.dispatch('visibilitychange');await f.land();assert.equal(f.document.getElementById('resign').disabled,false);assert.equal(f.document.querySelector('.feedback').style.visibility,undefined);
});

test('mehrere schnelle KI-Versuche werden in Reihenfolge mit je eigener Auswertung gezeigt',async()=>{
  const f=fixture('KI rät meinen Code');f.send();f.pick(own);f.document.getElementById('submit-code').dispatch('click');assert.equal(f.sent[0].action,'setSecret');f.match.setSecret(1,own);f.send();await settle();
  assert.equal(f.document.getElementById('own-secret').hidden,false);assert.equal(f.document.getElementById('resign').hidden,false);
  for(let i=0;i<3;i++){assert.equal(f.match.computerGuess(f.current).error,undefined);f.send();}
  assert.equal(f.document.querySelectorAll('.feedback').length,1);await f.land();assert.equal(f.document.querySelectorAll('.feedback').length,2);await f.land();assert.equal(f.document.querySelectorAll('.feedback').length,3);await f.land();assert.equal(f.frames.size,0);
  assert.equal(f.document.getElementById('submit-code').disabled,true);assert.equal(f.document.getElementById('resign').disabled,false);
});

test('ungeprüfte Reihen zeigen weder Treffer noch ein vorweggenommenes Nullergebnis',()=>{
  const f=fixture();f.send();assert.equal(f.document.querySelectorAll('.guess-row').length,10);assert.equal(f.document.querySelectorAll('.feedback').length,0);assert.equal(f.document.querySelector('.unchecked').textContent,'Ungeprüft');
});

test('der Größenwechsel korrigiert nur den tatsächlichen Überhang innerhalb des Brett-Scrollbereichs',()=>{
  const f=fixture();f.send();const board=f.document.getElementById('guess-board'),row=board.querySelector('[data-attempt="1"]');board.clientHeight=220;board.scrollTop=200;board.getBoundingClientRect=()=>({top:100,bottom:320});
  row.getBoundingClientRect=()=>({top:240-board.scrollTop,bottom:328-board.scrollTop});f.context.HogCodeBoard.focusRow(0);assert.equal(board.scrollTop,128);
  row.getBoundingClientRect=()=>({top:530-board.scrollTop,bottom:618-board.scrollTop});board.scrollTop=200;f.context.HogCodeBoard.focusRow(0);assert.equal(board.scrollTop,310);
});

test('die aktive Reihe folgt der fertig berechneten Brettgröße und verschiebt nach dem Finale nichts mehr',async()=>{
  const f=fixture();f.send();const board=f.document.getElementById('guess-board');assert.equal(f.context.boardResize.element,board);
  for(let i=0;i<3;i++){f.match.guess(1,['red','red','red','red']);f.send();await f.land();}
  board.clientHeight=220;board.scrollTop=336;board.getBoundingClientRect=()=>({top:155,bottom:375});
  board.querySelector('[data-attempt="4"]').getBoundingClientRect=()=>({top:455-board.scrollTop,bottom:543-board.scrollTop});
  f.context.boardResize.work();assert.equal(board.scrollTop,288);
  f.match.resign(1);f.send();await settle();board.scrollTop=123;f.context.boardResize.work();assert.equal(board.scrollTop,123);
});
