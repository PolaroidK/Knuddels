const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {setup,request,plain,root}=require('./domino-fixture'),{parsePage,createElement}=require('../../support/client-dom');
const client=path.join(root,'project/src/client');
function fixture(sound=false,seed=42,initial) {
 const f=setup(seed),document=parsePage(fs.readFileSync(path.join(client,'games/domino/index.html'),'utf8')),motions=[],sent=[],results=[];
 if(initial)initial(f);let receive,error,resign;
 document.createElement=tag=>Object.assign(createElement(tag),{focus(){document.activeElement=this;}});
 Object.assign(document.getElementById('chain-viewport'),{clientWidth:940,clientHeight:250,scrollLeft:0,scrollTop:0});
 const context={document,console,HogAssetUrl:p=>p,addEventListener(){},HogBoardResult:{create:()=>({show:m=>results.push(m),hide(){}})},
  HogResignConfirmation:{attach:(node,fn)=>{resign=fn;return {reset(){}};}},
  HogDominoMotion:{play:(view,state,event,done)=>{const cue=context.HogSound&&context.HogSound.cue('piece-place');motions.push({event,done(){if(cue&&['place','draw'].includes(event.type))cue();done();}});}},
  HogDominoTransport:{connect(){},onState:fn=>{receive=fn;},onError:fn=>{error=fn;},send:(type,data)=>{sent.push({type,...data});return true;}}};
 context.window=context;const sounds=sound?require('../../support/defeat-sound').attach(context,'domino',{lifecycle:true}):[];vm.createContext(context);
 for(const file of ['DominoTiles','DominoRules'])vm.runInContext(fs.readFileSync(path.join(root,'project/src/backend/games/domino/domain',file+'.js'),'utf8'),context);
 for(const file of ['app/hog-event-playback.js',...['geometry','layout','images','projection','board','view','game'].map(n=>'games/domino/app/domino-'+n+'.js')])vm.runInContext(fs.readFileSync(path.join(client,file),'utf8'),context,{filename:file});
 const send=(restored=false)=>receive(plain(f.snapshot(f.game,'human','',restored)));send(!!f.initialRestored);
 const finish=()=>{for(let n=0;n<motions.length;n++)if(!motions[n].finished){motions[n].finished=true;motions[n].done();}};
 return {...f,document,context,motions,sent,results,sounds,send,error,resign,finish,el:id=>document.getElementById(id),tile:id=>document.querySelector('[data-tile="'+id+'"]')};
}
function ready(f){while(f.game.current!==0){const g=f.game,move=f.computer.choose(f.computer.view(g),'medium');f.match.act(g,g.current,request(g,move));}f.send();f.finish();}
function select(f){const move=f.rules.options(f.game,0).moves[0];f.tile(move.tile).onclick();return move;}
test('trennt Auswahl und Bestätigung, erhält den Fokus und sperrt doppelte Aktionen',()=>{
 const f=fixture();ready(f);const move=f.rules.options(f.game,0).moves[0],button=f.tile(move.tile);f.document.activeElement=button;button.onclick();assert.equal(f.document.activeElement,button);
 assert.equal(f.el('left-end').disabled,move.side==='right');const side=move.side==='start'?'left':move.side;f.el(side+'-end').onclick();f.el(side+'-end').onclick();assert.equal(f.sent.length,1);assert.equal(f.sent[0].revision,f.game.turn);assert.ok(f.el('hand').querySelectorAll('button').every(b=>b.disabled));
 f.error({message:'Der Spielstand hat sich geändert.'});assert.match(f.el('status').textContent,/geändert/);assert.equal(f.tile(move.tile).disabled,false);f.tile(move.tile).onclick();assert.doesNotMatch(f.el('status').textContent,/geändert/);
});
test('reiht eigene und fremde Bewegungen ein und zeigt das Ergebnis erst nach der letzten Bewegung',()=>{
 const f=fixture();ready(f);const first=f.rules.options(f.game,0).moves[0];f.match.act(f.game,0,request(f.game,{type:'place',...first}));f.send();const pending=f.motions.length;
 const cpu=f.computer.choose(f.computer.view(f.game),'medium');f.match.act(f.game,1,request(f.game,cpu));f.send();assert.equal(f.motions.length,pending);
 f.match.resign('human',request(f.game));f.send();assert.equal(f.results.length,0);f.finish();assert.equal(f.results.length,1);assert.equal(f.el('status').hidden,true);assert.equal(f.el('resign').hidden,true);assert.equal(f.el('replay').disabled,false);assert.equal(f.el('hand').querySelectorAll('.playable').length,0);f.send();assert.equal(f.results.length,1);
});
test('zeigt Ziehen und Passen in getrennten Zuständen und keine gegnerischen Steinwerte',()=>{
 const f=fixture(false,42,f=>{f.game.chain=[{id:1,tile:27,left:6,right:6,seat:1}];f.game.players[0].hand=[0];f.game.players[1].hand=[7];f.game.stock=[1];f.game.current=0;});
 assert.equal(f.el('status').textContent,'Ziehe einen Stein.');assert.equal(f.el('draw').hidden,false);assert.equal(f.el('pass').hidden,true);f.el('draw').onclick();assert.equal(f.sent[0].type,'draw');assert.equal(f.el('draw').disabled,true);
 f.match.act(f.game,0,request(f.game,{type:'draw'}));f.send();f.finish();assert.equal(f.el('draw').hidden,true);assert.equal(f.el('pass').hidden,false);assert.match(f.el('status').textContent,/passe/);assert.equal(f.el('opponents').querySelectorAll('img').length,2);assert.equal(f.el('opponents').querySelectorAll('[data-tile]').length,0);
});
test('Start und eigene/gegnerische Steinbewegungen verwenden die gemeinsamen Klänge ohne Nachholen',()=>{
 const f=fixture(true),count=name=>f.sounds.all.filter(url=>url.includes('hog-'+name+'.wav')).length;assert.equal(count('game-start'),1);ready(f);const baseline=count('piece-place');
 const move=f.rules.options(f.game,0).moves[0];f.match.act(f.game,0,request(f.game,{type:'place',...move}));f.send();assert.equal(count('piece-place'),baseline);f.sounds.setEnabled(false);f.finish();f.sounds.setEnabled(true);assert.equal(count('piece-place'),baseline);
 const cpu=f.computer.choose(f.computer.view(f.game),'medium');f.match.act(f.game,1,request(f.game,cpu));f.send();f.finish();assert.equal(count('piece-place'),baseline+(['draw','place'].includes(cpu.type)?1:0));f.send();assert.equal(count('game-start'),1);
 f.error({message:'Ungültig'});assert.equal(count('action-error'),1);
});
test('zeigt eine Blockade mit geteilter kleinster Restaugensumme zentral und ohne Sieges- oder Niederlagenton',()=>{
 const f=fixture(true,42,f=>{f.game.chain=[{id:1,tile:27,left:6,right:6,seat:1}];f.game.players[0].hand=[2];f.game.players[1].hand=[7];f.game.stock=[];f.game.current=0;});
 f.match.act(f.game,0,request(f.game,{type:'pass'}));f.match.act(f.game,1,request(f.game,{type:'pass'}));f.send();assert.equal(f.results.length,0);f.finish();assert.equal(f.results.length,1);assert.equal(f.results[0].title,'Unentschieden');assert.match(f.results[0].detail,/blockiert/);assert.match(f.results[0].detail,/je 2 Restaugen/);assert.equal(f.sounds.length,0);assert.equal(f.sounds.wins.length,0);
});
test('persönlicher Sieg und Niederlage erklingen nach dem Abschluss, Aufgabe und Wiederöffnen bleiben neutral',()=>{
 for(const seat of [0,1]){const f=fixture(true,42,f=>{f.game.chain=[{id:1,tile:27,left:6,right:6,seat:1}];f.game.players[seat].hand=[6];f.game.current=seat;});f.match.act(f.game,seat,request(f.game,{type:'place',tile:6,side:'right'}));f.send();assert.equal(f.sounds.length,0);assert.equal(f.sounds.wins.length,0);f.finish();assert.equal(f.sounds.length,seat===1?1:0);assert.equal(f.sounds.wins.length,seat===0?1:0);f.send();assert.equal(f.results.length,1);}
 const f=fixture(true);f.match.resign('human',request(f.game));f.send();f.finish();assert.equal(f.sounds.length,0);assert.equal(f.sounds.wins.length,0);
 const restored=fixture(true,42,f=>{f.initialRestored=true;f.game.phase='finished';f.game.reason='hand';f.game.winners=[1];});assert.equal(restored.sounds.length,0);restored.send(true);assert.equal(restored.sounds.length,0);
});
