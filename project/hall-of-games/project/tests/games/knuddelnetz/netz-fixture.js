const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const backend=path.resolve(__dirname,'../../../src/backend');
function setup(options={}) {
  const context=vm.createContext({HOG:{game:{},core:{},ui:{},games:{}},Date,console});
  const load=file=>vm.runInContext(fs.readFileSync(path.join(backend,file),'utf8'),context,{filename:file});
  ['HogRandom','HogDice','HogAiLevels'].forEach(name=>load('core/'+name+'.js'));
  ['NetzTiles','NetzGeometry','NetzPlacement','NetzNetworks','NetzLongestRoute','NetzScoring','NetzRules','NetzSnapshot','NetzMatch','NetzComputer'].forEach(name=>load('games/knuddelnetz/domain/'+name+'.js'));
  const api=context.HOG.game,tiles=api.NetzTiles,geometry=api.NetzGeometry,placement=api.createNetzPlacement(tiles,geometry),networks=api.createNetzNetworks(tiles,geometry),longest=api.createNetzLongestRoute(tiles,geometry),scoring=api.createNetzScoring(networks,longest),rules=api.createNetzRules(tiles,placement);
  const random=context.HOG.core.createRandom(options.random || (()=>.12));
  const match=api.createNetzMatch(rules,scoring,options.roll || (()=>context.HOG.core.dice.many(4,random.next)),api.createNetzSnapshot(scoring,rules));
  const players=options.solo?[{id:'a',nick:'Alex'}]:[{id:'a',nick:'Alex'},{id:'b',nick:'Bea'}];
  const game=match.start(players,{timeout:false}).game;
  const computer=api.createNetzComputer(rules,scoring,geometry,context.HOG.core.aiLevels,random);
  return {context,load,tiles,geometry,placement,networks,longest,scoring,rules,match,game,computer};
}
function request(game,p,move={}) { return {matchId:game.id,round:game.round,revision:p.revision,...move}; }
function completeRound(f,p) { while(true){const moves=f.rules.moves(p,f.game.dice,false);if(!moves.length)break;const result=f.match.place(p.id,request(f.game,p,moves[0]));if(result.error)throw Error(result.error);}return f.match.ready(p.id,request(f.game,p)); }
const plain=value=>JSON.parse(JSON.stringify(value));
module.exports={setup,request,completeRound,plain,backend};
