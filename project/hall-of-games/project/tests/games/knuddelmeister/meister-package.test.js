const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../../../..'),client=path.join(root,'project/src/client'),backend=path.join(root,'project/src/backend');
test('liefert alle 16 präzisen PNG-Karten und ein eigenes 64×64-Nicklistenmotiv',()=>{
  const {cards}=require('./meister-fixture').setup();
  for(const card of cards.list()){const png=fs.readFileSync(path.join(client,'games/knuddelmeister/assets/cards',card.id+'.png'));assert.equal(png.readUInt32BE(16),640);assert.equal(png.readUInt32BE(20),400);}
  const nick=fs.readFileSync(path.join(client,'assets/nicklist/knuddelmeister.png'));assert.equal(nick.readUInt32BE(16),64);assert.equal(nick.readUInt32BE(20),64);
});
test('verwendet gemeinsame HOG-Verträge, Originalfiguren und einen eigenen PNG-Spieltisch',()=>{
  const html=fs.readFileSync(path.join(client,'games/knuddelmeister/index.html'),'utf8'),view=fs.readFileSync(path.join(client,'games/knuddelmeister/app/meister-view.js'),'utf8');
  assert.match(html,/app\/hog-event-playback.js/);assert.match(html,/app\/hog-state-sync.js/);assert.match(html,/app\/hog-board-result.js/);assert.match(html,/app\/hog-resign-confirmation.js/);
  assert.match(view,/assets\/figures\/full\/knuddel-/);assert.match(view,/HogBoardResult.create/);assert.doesNotMatch(html+view,/<canvas|<svg|\.getContext\(/);
  const manifest=require('../../../config/game-packages');assert.ok(manifest.knuddelmeister.clientRuntimeModules.some(entry=>entry.source.endsWith('/MeisterCards.js')));
  for(const area of ['project/src/backend/games/knuddelmeister','project/src/client/games/knuddelmeister']){
    function visit(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isDirectory())visit(p);else if(/\.(js|css|html)$/.test(e.name))assert.ok(fs.readFileSync(p,'utf8').length<9500,p);}}
    visit(path.join(root,area));
  }
});
test('neues Spiel wird gleichzeitig in News, /new und ausführlichem Newsletter angekündigt',()=>{
  const {compilePlayerNews}=require('../../../tools/buildPlayerNews'),config=require('../../../config/player-news'),packages=require('../../../config/game-packages');
  const feed=compilePlayerNews(packages,config),story=feed.entries.find(entry=>entry.gameId==='knuddelmeister');assert.ok(story);assert.ok(feed.current.some(entry=>entry.title===story.title));
  assert.match(story.newsletter,/Meister/);assert.match(story.newsletter,/Computerstufen/);assert.ok(story.newsletter.length>=250);assert.ok(!config.legacyPackages.includes('knuddelmeister'));
});
test('wertet nur menschliche Duelle für die Rangliste und gibt Computerplätze trotzdem frei',()=>{
  const {context,load}=require('./meister-fixture').setup();let callback;const recorded=[],released=[],announced=[];
  context.HOG.games={};context.require=()=>{};
  context.HOG.ui.createMeisterOverlay=()=>({});context.HOG.ui.createMeisterEvents=(match,rules,computer,callbacks)=>{callback=callbacks.onFinished;return {};};
  context.HOG.ui.createMeisterLobby=()=>({releasePlayers:ids=>released.push(ids)});context.HOG.core.finishLobbyGame=(lobby,game)=>recorded.push(game);
  load('games/knuddelmeister/HogKnuddelmeisterGame.js');context.HOG.games.knuddelmeister.create({results:{announce:(info,game)=>announced.push(info)}});
  callback({players:[{id:'a'},{id:'bot',computer:true}]});assert.equal(recorded.length,0);assert.equal(released.length,1);
  callback({players:[{id:'a'},{id:'b'}]});assert.equal(recorded.length,1);assert.equal(announced.length,2);assert.equal(announced[0].id,'knuddelmeister');
});
