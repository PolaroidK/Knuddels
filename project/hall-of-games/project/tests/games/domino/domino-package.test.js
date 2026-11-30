const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {root,setup}=require('./domino-fixture'),client=path.join(root,'project/src/client');
test('deklariert eigene Motive, gemeinsame Verträge und eine einzige Regelquelle ohne Canvas',()=>{
 const manifest=require('../../../config/game-packages'),pack=manifest.domino,html=fs.readFileSync(path.join(client,'games/domino/index.html'),'utf8');
 for(const file of ['hog-state-sync','hog-event-playback','hog-board-result','hog-resign-confirmation','hog-sound','hog-game-sounds'])assert.ok(html.includes('../../app/'+file+'.js'));
 assert.ok(pack.assets.includes('assets/audio/hog-piece-place.wav'));assert.equal(pack.clientRuntimeModules.length,2);assert.doesNotMatch(html,/<canvas|<svg|webgl/i);
 const icon=fs.readFileSync(path.join(client,'assets/nicklist/domino.png')),art=fs.readFileSync(path.join(client,'assets/game-art/domino.png'));
 assert.equal(icon.readUInt32BE(16),64);assert.equal(icon.readUInt32BE(20),64);assert.equal(art.readUInt32BE(16)/art.readUInt32BE(20),4/3);
 for(const area of ['backend','client']){const visit=dir=>{for(const e of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,e.name);if(e.isDirectory())visit(file);else if(/\.(js|css|html)$/.test(file)){const source=fs.readFileSync(file,'utf8');assert.ok(source.length<9500,file);assert.doesNotMatch(source,/<canvas|<svg|CanvasRenderingContext2D|\.getContext\(/,file);}}};visit(path.join(root,'project/src',area,'games/domino'));}
});
test('zeigt die drei zentralen Computerstufen auch im reinen Computer-Startformular',()=>{
 const f=setup();f.load('core/HogLobbyFactory.js');f.load('games/domino/ui/DominoLobby.js');let config;
 f.context.HOG.ui.createDominoLobby({create:value=>{config=value;return {}; }},{});
 const strength=config.options.find(o=>o.id==='strength');assert.deepEqual(Array.from(strength.values),['easy','medium','hard']);assert.equal(config.solo,true);assert.equal(config.options.find(o=>o.id==='opponents').values.length,3);
});
test('kündigt Domino als neuestes Spiel in News, /new und Newsletter an',()=>{
 const {compilePlayerNews}=require('../../../tools/buildPlayerNews'),config=require('../../../config/player-news'),packages=require('../../../config/game-packages'),feed=compilePlayerNews(packages,config),story=feed.entries.find(e=>e.gameId==='domino');
 assert.ok(story);assert.equal(feed.current[0].title,story.title);assert.ok(feed.current.length<=5);assert.match(story.newsletter,/genau einmal/);assert.match(story.newsletter,/Spielgeräusche/);assert.ok(story.newsletter.length>=250&&story.newsletter.length<=360);assert.ok(!config.legacyPackages.includes('domino'));
});
