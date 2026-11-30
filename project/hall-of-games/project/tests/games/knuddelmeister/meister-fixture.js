const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const backend=path.resolve(__dirname,'../../../src/backend');
function setup() {
  const context=vm.createContext({HOG:{game:{},core:{},ui:{}},Date,console});
  function load(file) { vm.runInContext(fs.readFileSync(path.join(backend,file),'utf8'),context,{filename:file}); }
  ['HogRandom','HogAiLevels'].forEach(name=>load('core/'+name+'.js'));
  ['MeisterCards','MeisterRules','MeisterSnapshot','MeisterMatch','MeisterComputer'].forEach(name=>load('games/knuddelmeister/domain/'+name+'.js'));
  const cards=context.HOG.game.MeisterCards,rules=context.HOG.game.createMeisterRules(cards);
  const match=context.HOG.game.createMeisterMatch(rules,context.HOG.game.createMeisterSnapshot(rules),cards=>cards);
  const game=match.start([{id:'a',nick:'Alex'},{id:'b',nick:'Bea'}],{timeout:false}).game;
  return {context,load,cards,rules,match,game,computer:context.HOG.game.createMeisterComputer(rules,context.HOG.core.aiLevels,{chance:()=>false,pick:values=>values[0]})};
}
function request(game,move) { return {...move,matchId:game.id,ply:game.ply}; }
module.exports={setup,request,backend};
