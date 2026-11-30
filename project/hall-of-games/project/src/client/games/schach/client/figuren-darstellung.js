import * as THREE from 'three';
import { zugAnimation } from './zug-animation.js';

// Hält Modelle und deren vollständige Bewegung getrennt von Licht, Kamera und Bedienung.
export function figurenDarstellung(gruppe, felder, lader, qualitaet, render) {
  var namen=['','bauer','springer','laeufer','turm','dame','koenig'], figuren={},ladungen={},zugAnzahl=null;
  function entfernen(index) { if(figuren[index]){gruppe.remove(figuren[index]);delete figuren[index];}delete ladungen[index]; }
  function einrichten(model,point) {
    var stufe=qualitaet();model.position.set(point.x,0,point.z);
    model.traverse(function(node){if(node.isMesh){node.castShadow=stufe.schatten;node.receiveShadow=stufe.schatten;if(stufe.material==='einfach'&&node.material){node.material.clearcoat=0;node.material.sheen=0;}}});
  }
  function nachladen(piece,index,point) {
    var name=(piece>0?'weiss-':'schwarz-')+namen[Math.abs(piece)];ladungen[index]=piece;
    return lader.hole(name).then(function(model){
      if(ladungen[index]!==piece){return;}delete ladungen[index];
      if(model&&point){einrichten(model,point);model.userData.schachFigur=piece;figuren[index]=model;gruppe.add(model);render();}
    });
  }
  async function update(state) {
    var count=(state.moves||[]).length,motion={moved:{},finished:Promise.resolve(),promotion:null};
    if(zugAnzahl!==null&&count>zugAnzahl){motion=zugAnimation(figuren,felder,entfernen,render,state);}zugAnzahl=count;
    var loads=state.board.map(function(piece,index){
      var point=felder[window.HogChessRules.name(index)],model=figuren[index];
      if(motion.moved[index]){return null;}if(!piece){entfernen(index);return null;}
      if(model&&model.userData.schachFigur===piece){einrichten(model,point);return null;}
      if(model){entfernen(index);}return ladungen[index]===piece?null:nachladen(piece,index,point);
    });
    await Promise.all(loads.concat([motion.finished]));
    if(motion.promotion!==null){var index=motion.promotion;entfernen(index);await nachladen(state.board[index],index,felder[window.HogChessRules.name(index)]);}
    render();
  }
  return {update:update};
}
