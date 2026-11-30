const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {setup}=require('./netz-fixture'),root=path.resolve(__dirname,'../../../..'),client=path.join(root,'project/src/client');
test('liefert maßhaltige PNG-Materialien, alle Würfelflächen und ein eigenes Nicklistenmotiv',()=>{
  const f=setup();for(const tile of f.tiles.list())for(const [folder,name] of [['tiles','route-'+tile.id+'.png']]){const png=fs.readFileSync(path.join(client,'games/knuddelnetz/assets',folder,name));assert.equal(png.readUInt32BE(16),320);assert.equal(png.readUInt32BE(20),320);}
  for(const colour of ['white','red'])for(let face=1;face<=6;face++)assert.ok(fs.existsSync(path.join(client,'games/knuddelnetz/assets/dice','route-'+colour+'-'+face+'.png')));
  const board=fs.readFileSync(path.join(client,'games/knuddelnetz/assets/netz-board-v1.png'));assert.equal(board.readUInt32BE(16),f.geometry.page);assert.equal(board.readUInt32BE(20),f.geometry.page);
  const icon=fs.readFileSync(path.join(client,'assets/nicklist/knuddelnetz.png'));assert.equal(icon.readUInt32BE(16),64);assert.equal(icon.readUInt32BE(20),64);
});
test('verwendet gemeinsame HOG-Verträge und Symbolflächen ohne eigene Würfeltechnik oder Canvas',()=>{
  const html=fs.readFileSync(path.join(client,'games/knuddelnetz/index.html'),'utf8'),motion=fs.readFileSync(path.join(client,'games/knuddelnetz/app/netz-motion.js'),'utf8');
  for(const name of ['channel-theme','hog-event-playback','hog-state-sync','hog-board-result','hog-resign-confirmation','hog-dice-arena'])assert.ok(html.includes('/'+name+'.js'));
  assert.match(motion,/HogDiceArena.registerSet/);assert.match(motion,/HogDiceArena.roll/);assert.doesNotMatch(html+motion,/<canvas|<svg|\.getContext\(/);
  for(const area of ['project/src/backend/games/knuddelnetz','project/src/client/games/knuddelnetz']){const visit=dir=>{for(const e of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,e.name);if(e.isDirectory())visit(file);else if(/\.(js|css|html)$/.test(file))assert.ok(fs.readFileSync(file,'utf8').length<9500,file);}};visit(path.join(root,area));}
});
test('kündigt Knuddelnetz in den fünf aktuellen News sowie in /new und Newsletter an',()=>{
  const {compilePlayerNews}=require('../../../tools/buildPlayerNews'),config=require('../../../config/player-news'),packages=require('../../../config/game-packages'),feed=compilePlayerNews(packages,config),story=feed.entries.find(e=>e.gameId==='knuddelnetz');assert.ok(story);assert.ok(feed.current.some(e=>e.title===story.title));assert.ok(feed.current.length<=5);assert.match(story.newsletter,/Straßen/);assert.match(story.newsletter,/Computerstufen/);assert.ok(story.newsletter.length>=250&&story.newsletter.length<=360);assert.ok(!config.legacyPackages.includes('knuddelnetz'));
});
test('wertet menschliche Duelle, aber weder Solo noch Computerpartien in der Rangliste',()=>{
  const f=setup();let finish;const records=[],released=[];f.context.require=()=>{};f.context.HOG.ui.createNetzOverlay=()=>({});f.context.HOG.ui.createNetzEvents=(m,c,cb)=>{finish=cb.onFinished;return {};};f.context.HOG.ui.createNetzLobby=()=>({releasePlayers:ids=>released.push(ids)});f.context.HOG.core.finishLobbyGame=(l,g)=>records.push(g);f.load('games/knuddelnetz/HogKnuddelnetzGame.js');f.context.HOG.games.knuddelnetz.create({});
  finish({players:[{id:'a'}]});finish({players:[{id:'a'},{id:'bot',computer:true}]});assert.equal(records.length,0);assert.equal(released.length,2);finish({players:[{id:'a'},{id:'b'}]});assert.equal(records.length,1);
});
