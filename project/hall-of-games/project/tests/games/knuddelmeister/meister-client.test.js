const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {setup,request,backend}=require('./meister-fixture');
const {parsePage,createElement}=require('../../support/client-dom');
const client=path.resolve(__dirname,'../../../src/client');
const plain=value=>JSON.parse(JSON.stringify(value));
function fixture(withSound = false) {
  const f=setup(),document=parsePage(fs.readFileSync(path.join(client,'games/knuddelmeister/index.html'),'utf8')),motions=[],sent=[],results=[];
  document.createElement=tag=>Object.assign(createElement(tag),{style:{},focus(){this.focused=true;document.activeElement=this;}});
  let receive,error;
  const context={document,HogAssetUrl:p=>p,HogRuntimeActivity:{interval(){}},HogBoardResult:{create:()=>({show:model=>results.push(model),hide(){}})},
    HogResignConfirmation:{attach:()=>({reset(){}})},HogMeisterMotion:{play:(state,event,done)=>motions.push({event,done})},
    HogMeisterTransport:{connect(){},onState:fn=>{receive=fn;},onError:fn=>{error=fn;},move:action=>{sent.push(action);return true;},resign:()=>true,replay:()=>true}};
  context.window=context;
  const sounds = withSound ? require('../../support/defeat-sound').attach(context, 'knuddelmeister', withSound) : [];vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(backend,'games/knuddelmeister/domain/MeisterCards.js'),'utf8'),context);
  for(const file of ['app/hog-event-playback.js','games/knuddelmeister/app/meister-slots.js','games/knuddelmeister/app/meister-view.js','games/knuddelmeister/app/meister-game.js'])vm.runInContext(fs.readFileSync(path.join(client,file),'utf8'),context,{filename:file});
  const send=()=>receive(plain(f.match.snapshot(f.game,'a')));send();
  return { sounds,...f,document,context,motions,sent,results,send,error,el:id=>document.getElementById(id),tile:field=>document.querySelector('[data-field="'+field+'"]')};
}
test('Der persönliche Sieg erklingt erst im sichtbaren Abschluss',async()=>{const f=fixture({lifecycle:true});f.match.resign('b');f.send();assert.equal(f.sounds.wins.length,0);for(const motion of f.motions)motion.done();assert.equal(f.sounds.wins.length,1);});

test('Meisterzüge unterscheiden Setzen und Schlag und verwerfen stummgeschaltete Bewegungsgeräusche',()=>{
  const f=fixture({lifecycle:true}),count=name=>f.sounds.all.filter(url=>url.includes('hog-'+name+'.wav')).length;
  assert.equal(count('game-start'),1);f.match.move(f.game.turn,request(f.game,f.rules.moves(f.game)[0]));f.send();assert.equal(count('piece-place'),0);f.motions[0].done();assert.equal(count('piece-place'),1);
  const g=fixture({lifecycle:true}),move=g.rules.moves(g.game)[0];g.game.board[move.to]=g.game.board[move.from]>0?-1:1;g.send();
  g.match.move(g.game.turn,request(g.game,move));g.send();assert.ok(g.motions[0].event.captured);g.sounds.setEnabled(false);g.sounds.setEnabled(true);g.motions[0].done();
  assert.equal(g.sounds.all.filter(url=>url.includes('hog-piece-capture.wav')).length,0);
});

test('Niederlagenton wartet auf den letzten bestätigten Meister-Zug',()=>{
  const f=fixture(true);f.match.resign('a');f.send();assert.equal(f.sounds.length,0);
  f.motions[0].done();f.send();assert.equal(f.sounds.length,1);
});

test('zeigt genau eine Handlungsanzeige und schaltet Karte, Figur und Ziel nacheinander frei',()=>{
  const f=fixture(),move=f.rules.moves(f.game)[0];assert.equal(f.el('status').textContent,'Wähle eine Zugkarte');
  assert.ok(f.el('board').querySelectorAll('button').every(tile=>tile.disabled));
  const card=f.el('own-cards').children.find(c=>c.dataset.card===move.card);card.onclick();assert.equal(f.el('status').textContent,'Wähle Figur und Zielfeld');assert.equal(f.tile(move.from).disabled,false);
  f.tile(move.from).onclick();assert.equal(f.tile(move.to).disabled,false);f.tile(move.to).onclick();f.tile(move.to).onclick();
  assert.equal(f.sent.length,1);assert.equal(f.sent[0].matchId,f.game.id);assert.equal(f.sent[0].ply,0);assert.ok(f.el('board').querySelectorAll('button').every(tile=>tile.disabled));
});
test('ordnet echte Menschen- und Antwortzüge und unterbricht die erste Animation nicht',()=>{
  const f=fixture();f.match.move(f.game.turn,request(f.game,f.rules.moves(f.game)[0]));f.send();assert.equal(f.motions.length,1);
  f.match.move(f.game.turn,request(f.game,f.rules.moves(f.game)[0]));f.send();assert.equal(f.motions.length,1);
  f.motions[0].done();assert.equal(f.motions.length,2);f.motions[1].done();assert.equal(f.el('status').textContent,'Wähle eine Zugkarte');
  assert.equal(f.el('own-cards').children.length,2);assert.equal(f.el('rival-cards').children.length,2);assert.equal(f.el('exchange-card').children.length,1);
});
test('zeigt das Ergebnis genau einmal nach der letzten Animation und sperrt alle Züge',()=>{
  const f=fixture();f.match.resign('b');f.send();assert.equal(f.results.length,0);assert.equal(f.el('replay').disabled,true);
  f.motions[0].done();assert.equal(f.results.length,1);assert.equal(f.results[0].title,'Du gewinnst!');assert.equal(f.el('status').hidden,true);assert.equal(f.el('resign').hidden,true);
  assert.ok(f.el('board').querySelectorAll('button').every(tile=>tile.disabled));assert.equal(f.el('replay').disabled,false);f.send();assert.equal(f.results.length,1);
});
test('erhält Fehlerrückmeldungen bei unverändertem Wiederverbinden und löscht sie bei neuer Auswahl',()=>{
  const f=fixture();f.error({message:'Diese Karte gehört dir nicht.'});assert.equal(f.el('status').textContent,'Diese Karte gehört dir nicht.');f.send();assert.equal(f.el('status').textContent,'Diese Karte gehört dir nicht.');f.el('own-cards').children[0].onclick();assert.notEqual(f.el('status').textContent,'Diese Karte gehört dir nicht.');
});
test('dreht Brettkoordinaten und gegnerische Karten genau um 180 Grad, ohne die Figur zu verzerren',()=>{
  const f=fixture(),slots=f.context.HogMeisterSlots;for(let field=0;field<25;field++){assert.deepEqual(plain(slots.rect(field,1)),plain(slots.rect(24-field,0)));}
  assert.equal(f.el('own-cards').querySelectorAll('.reversed-pattern').length,0);assert.equal(f.el('rival-cards').querySelectorAll('.reversed-pattern').length,2);
  assert.equal(f.tile(22).querySelector('img').src,'../../assets/figures/full/knuddel-turquoise-king.png');
});
test('zeigt bei vollständiger Blockade den expliziten Kartentausch und sendet keine Figurenbewegung',()=>{
  const f=fixture();f.game.board.fill(0);f.game.board[0]=2;for(let i=1;i<5;i++)f.game.board[i]=1;f.game.board[24]=-2;f.game.hands[0]=['crab','boar'];f.send();
  assert.equal(f.el('pass').hidden,true);f.el('own-cards').children[0].onclick();assert.equal(f.el('pass').hidden,false);assert.match(f.el('status').textContent,/Keine Figur kann ziehen/);
  f.el('pass').onclick();assert.equal(f.sent.length,1);assert.equal(f.sent[0].card,'crab');assert.equal(f.sent[0].from,null);assert.equal(f.sent[0].to,null);
});
test('erhält den Tastaturfokus beim Auswählen einer Bewegungskarte',()=>{
  const f=fixture(),card=f.el('own-cards').children[0];f.document.activeElement=card;card.onclick();const selected=f.el('own-cards').children.find(c=>c.dataset.card===card.dataset.card);assert.ok(selected.focused);
});
