const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {parsePage,createElement}=require('../../support/client-dom');
const root=path.resolve(__dirname,'../../../src'),game='client/games/schach/';
async function settle(){for(let i=0;i<12;i++)await Promise.resolve();}
function fixture(computer=false,withSound=false){
  const backend={HOG:{core:{},game:{}}};backend.window=backend;
  const rules=['ChessBoard','ChessMoves','ChessExecution','ChessStatus','ChessNotation'].map(n=>'backend/games/schach/shared/'+n+'.js');
  for(const file of ['backend/core/HogAiLevels.js',...rules,'backend/games/schach/domain/ChessClock.js','backend/games/schach/domain/ChessMatch.js'])vm.runInNewContext(fs.readFileSync(path.join(root,file),'utf8'),backend);
  const match=backend.HOG.game.createChessMatch(backend.HOG.game.createChessClock());
  const state=match.start([{id:'a',nick:'PremiumTestMitLangemNick'},{id:'b',nick:'Suri (KI)',computer}],{side:'white',timeMode:'10+0'}).game;
  const document=parsePage(fs.readFileSync(path.join(root,game,'index.html'),'utf8')),sent=[],updates=[],landings=[],engines=[],finales=[];let receive,onError,lastPly=null;
  document.createTextNode=text=>{const node=createElement('span');node.textContent=text;return node;};
  const dialog=document.getElementById('promotion-dialog');dialog.showModal=()=>{dialog.open=true;};dialog.close=()=>{dialog.open=false;if(dialog.onclose)dialog.onclose();};
  const resign=document.getElementById('resign');resign.insertAdjacentElement=(where,node)=>{const p=resign.parentNode;p.insertBefore(node,p.children[p.children.indexOf(resign)+1]);};
  const context={document,Client:{pageData:{sound:true}},navigator:{clipboard:{writeText:()=>Promise.resolve()}},setTimeout:()=>1,clearTimeout(){},close(){},
    HogChessBoard:{camera(){}},HogChessMarkers:{render(){}},HogChessPieces:{label:()=>'Bauer',name:type=>['','bauer','springer','laeufer','turm','dame','koenig'][Math.abs(type)]},
    HogChessEngine:{choose(s,callback){engines.push({ply:s.moves.length,callback});return true;}},HogVictoryFireworks:{play(options){finales.push(options);}},
    HogSchachTransport:{connect(){},onState(fn){receive=fn;},onError(fn){onError=fn;},move(from,to,promotion){sent.push({type:'move',from,to,promotion});return true;},computerMove(move){sent.push({type:'computer',...move});return true;},draw(){sent.push({type:'draw'});return true;},decline(){sent.push({type:'decline'});return true;},resign(){sent.push({type:'resign'});return true;},replay(){sent.push({type:'replay'});return true;}}};context.window=context;
  const sounds=withSound?require('../../support/defeat-sound').attach(context,'schach',withSound):[];
  for(const file of ['client/app/game-notice.js','client/app/hog-board-result.js','client/app/hog-victory.js','client/app/hog-resign-confirmation.js',...['figuren-ansicht','eingabe','umwandlung-dialog','zugliste','schach-view','schach-ui'].map(n=>game+'app/'+n+'.js')])vm.runInNewContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
  context.HogBoardResult.install(document);
  const renderer={update(s,selected){updates.push({ply:s.moves.length,selected});const changed=lastPly!==null&&s.moves.length>lastPly;lastPly=s.moves.length;return changed?new Promise(resolve=>landings.push(resolve)):Promise.resolve();}};
  const snapshot=()=>JSON.parse(JSON.stringify(match.snapshot(state,'a')));
  function move(who,from,to,promotion){assert.equal(match.move(who,{from:backend.HogChessRules.index(from),to:backend.HogChessRules.index(to),promotion}).error,undefined);}
  return {sounds,context,document,match,state,rules:backend.HogChessRules,sent,updates,landings,engines,finales,move,snapshot,send(packet=snapshot()){receive(packet);},ready(){context.HogChessUi.ready(renderer);},choose(square){context.HogChessUi.chooseSquare(backend.HogChessRules.index(square));},async land(){assert.ok(landings.length);landings.shift()();await settle();},error(message){onError({message});}};
}

test('Schach vertont Landung und Schlag; der Tonschalter unterdrückt auch ausstehende Bewegungen',async()=>{
  const f=fixture(false,{lifecycle:true}),count=name=>f.sounds.all.filter(url=>url.includes('hog-'+name+'.wav')).length;let now=1000;f.context.Date={now:()=>now};
  f.send();f.ready();await settle();assert.equal(count('game-start'),1);
  f.move('a','e2','e4');f.send();assert.equal(count('piece-place'),0);await f.land();assert.equal(count('piece-place'),1);
  now+=500;f.move('b','d7','d5');f.send();await f.land();assert.equal(count('turn-notification'),1);
  now+=500;f.move('a','e4','d5');f.send();assert.equal(count('piece-capture'),0);f.sounds.setEnabled(false);f.sounds.setEnabled(true);await f.land();assert.equal(count('piece-capture'),0);
  f.sounds.setEnabled(false);const before=f.sounds.all.length;f.error('Abgewiesen');assert.equal(f.sounds.all.length,before);
});

test('Niederlagenton wartet auf die tatsächliche Figurenlandung',async()=>{
  const f=fixture(false,true);f.send();f.ready();await settle();f.move('a','e2','e4');f.send();f.match.resign('a');f.send();
  assert.equal(f.sounds.length,0);await f.land();f.send();await settle();assert.equal(f.sounds.length,1);
  const draw=fixture(false,true);draw.send({...draw.snapshot(),phase:'finished',result:'1/2-1/2'});draw.ready();await settle();assert.equal(draw.sounds.length,0);
});

test('Uhrstände erhalten die Auswahl und geben einen noch unbestätigten Zug nicht erneut frei',async()=>{
  const f=fixture();f.send();f.ready();await settle();f.choose('a1');assert.equal(f.document.getElementById('status').textContent,'Diese Figur kann gerade nicht ziehen.');f.choose('e2');assert.equal(f.document.getElementById('status').textContent,'Zielfeld wählen');
  f.send();await settle();assert.equal(f.document.getElementById('status').textContent,'Zielfeld wählen');
  f.choose('e4');assert.equal(f.sent.length,1);f.send();await settle();f.choose('d2');f.choose('d4');assert.equal(f.sent.length,1);
  assert.equal(f.document.getElementById('resign').disabled,true);
  f.error('Dieser Zug wurde abgewiesen.');f.send();await settle();assert.equal(f.document.getElementById('status').textContent,'Dieser Zug wurde abgewiesen.');
  f.choose('e2');f.choose('e4');assert.equal(f.sent.length,2);
});

test('schnelle Folgeantwort und Finale warten auf beide tatsächlichen Bewegungsabschlüsse',async()=>{
  const f=fixture();f.send();f.ready();await settle();f.move('a','e2','e4');f.send();f.move('b','e7','e5');f.send();f.match.resign('b');f.send();f.error('Eine verspätete Aktion wurde abgewiesen.');
  assert.equal(f.landings.length,1);assert.equal(f.document.getElementById('result-dialog').hidden,true);assert.equal(f.finales.length,0);
  await f.land();assert.equal(f.landings.length,1);assert.equal(f.document.getElementById('result-dialog').hidden,true);
  f.choose('d2');f.choose('d4');assert.equal(f.sent.length,0);await f.land();
  assert.equal(f.document.getElementById('result-dialog').hidden,false);assert.equal(f.document.getElementById('status').textContent,'');assert.equal(f.finales.length,1);
  assert.equal(f.document.querySelectorAll('.hog-board-result').length,1);assert.equal(f.document.querySelectorAll('.active-player').length,0);
  f.send();await settle();assert.equal(f.finales.length,1);f.document.getElementById('result-replay').onclick();assert.equal(f.sent.at(-1).type,'replay');
});

test('die KI startet erst nach der eigenen Landung und wird durch reine Uhrstände nicht doppelt angefordert',async()=>{
  const f=fixture(true);f.send();f.ready();await settle();f.move('a','e2','e4');f.send();assert.equal(f.engines.length,0);assert.equal(f.document.getElementById('player-card').classList.contains('active-player'),true);await f.land();assert.equal(f.engines.length,1);assert.equal(f.document.getElementById('opponent-card').classList.contains('active-player'),true);
  f.send();await settle();assert.equal(f.engines.length,1);f.engines[0].callback({from:52,to:36});assert.equal(f.sent.at(-1).type,'computer');assert.equal(f.document.getElementById('resign').disabled,true);
});

test('ein gegnerisches Remisangebot ist ausdrücklich annehmbar und endet als einzige Brettszene',async()=>{
  const f=fixture();f.send();f.ready();await settle();f.match.offerDraw('b');f.send();await settle();
  const accept=f.document.getElementById('draw');assert.equal(accept.hidden,false);assert.equal(accept.textContent,'Annehmen');assert.equal(f.document.getElementById('decline-draw').hidden,false);
  accept.onclick();assert.equal(f.sent.at(-1).type,'draw');assert.equal(f.match.offerDraw('a').error,undefined);f.send();await settle();
  assert.equal(f.document.getElementById('result-title').textContent,'Remis');assert.equal(f.finales.length,0);assert.equal(f.document.getElementById('status').textContent,'');
});

test('eine schnelle KI-Antwort geht während eines ausstehenden Remisangebots nicht verloren',async()=>{
  const f=fixture(true);f.send();f.ready();await settle();f.move('a','e2','e4');f.send();await f.land();
  f.document.getElementById('draw').onclick();assert.equal(f.sent.at(-1).type,'draw');
  f.engines[0].callback({from:52,to:36});assert.equal(f.sent.filter(x=>x.type==='computer').length,0);
  f.match.offerDraw('a');f.send();await settle();assert.equal(f.sent.filter(x=>x.type==='computer').length,1);
});

test('eine fehlgeschlagene KI-Berechnung erzeugt keine wiederholte Berechnungsschleife',async()=>{
  const f=fixture(true);f.send();f.ready();await settle();f.move('a','e2','e4');f.send();await f.land();
  f.engines[0].callback(null);f.send();await settle();assert.equal(f.engines.length,1);
  assert.match(f.document.getElementById('status').textContent,/Computerzug konnte nicht berechnet/);
});

test('Umwandlung sperrt weitere Züge und Abbrechen gibt die Auswahl wieder frei',async()=>{
  const f=fixture();f.state.state=f.rules.create('8/P7/8/8/8/8/8/k6K w - - 0 1');
  f.send();f.ready();await settle();f.choose('a7');f.choose('a8');assert.equal(f.document.getElementById('promotion-dialog').open,true);assert.equal(f.document.getElementById('status').textContent,'Umwandlungsfigur wählen');
  f.choose('a7');f.choose('a8');assert.equal(f.sent.length,0);f.document.getElementById('promotion-dialog').close();assert.equal(f.document.getElementById('resign').disabled,false);
  f.choose('a7');f.choose('a8');f.document.getElementById('promotion-options').children[0].dispatch('click');assert.equal(f.sent.length,1);assert.equal(f.sent[0].promotion,5);
});
