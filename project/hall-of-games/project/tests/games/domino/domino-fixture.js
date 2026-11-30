const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../../../..');
function setup(seed=42,count=2){
 const context=vm.createContext({HOG:{core:{},game:{},ui:{},games:{}},setTimeout,clearTimeout,Date,console});
 const load=file=>vm.runInContext(fs.readFileSync(path.join(root,'project/src/backend',file),'utf8'),context);
 for(const file of ['core/HogRandom.js','core/HogAiLevels.js','core/HogPlayerColours.js'])load(file);
 let value=seed;const random=context.HOG.core.createRandom(()=>{value=(value*1664525+1013904223)>>>0;return value/4294967296;});
 for(const name of ['DominoTiles','DominoRules','DominoSnapshot','DominoMatch','DominoComputer'])load('games/domino/domain/'+name+'.js');
 const tiles=context.HOG.game.DominoTiles,rules=context.HOG.game.createDominoRules(tiles),snapshot=context.HOG.game.createDominoSnapshot(rules),match=context.HOG.game.createDominoMatch(tiles,rules,random,snapshot);
 const players=Array.from({length:count},(_,seat)=>({id:seat?'cpu-'+seat:'human',nick:seat?'Computer '+seat:'Testgast',computer:!!seat,colour:['green','red','blue','yellow'][seat]}));
 const game=match.start(players,'medium').game,computer=context.HOG.game.createDominoComputer(tiles,rules,context.HOG.core.aiLevels,random);
 return {context,load,tiles,rules,snapshot,match,game,computer,random};
}
function request(game,extra){return Object.assign({matchId:game.id,revision:game.turn},extra);}
function plain(value){return JSON.parse(JSON.stringify(value));}
module.exports={setup,request,plain,root};
