const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../../../src/backend');
function setup(count=2) {
  const timers=[],messages=[],context={HOG:{core:{computerTurns:{thinkDelay:()=>0}},game:{},ui:{}},Math:Object.create(Math),setTimeout(work,delay){const timer={work,delay,unref(){}};timers.push(timer);return timer;},clearTimeout(timer){if(timer)timer.cancelled=true;}};
  context.Math.random=()=>.2;
  for(const file of ['core/HogPlayerColours.js','core/HogRandom.js','core/HogDice.js','core/HogStateSync.js','core/HogSessionPublisher.js',...['KnuddelrennenRules','KnuddelrennenSnapshot','KnuddelrennenMatch','KnuddelrennenComputer'].map(name=>'games/knuddelrennen/domain/'+name+'.js'),'games/knuddelrennen/ui/HogKnuddelrennenEvents.js'])vm.runInNewContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
  const rules=context.HOG.game.createKnuddelrennenRules(),match=context.HOG.game.createKnuddelrennenMatch(rules),computer=context.HOG.game.createKnuddelrennenComputer(rules);
  const players=Array.from({length:count},(_,i)=>({id:'9876543210-lange-rennkennung-'+i,nick:'LangerRennTestnickname-'+i,colour:['orange','blue','green','purple'][i]}));
  return {context,rules,match,computer,players,timers,messages};
}
function plain(value){return JSON.parse(JSON.stringify(value));}
module.exports={setup,plain};
