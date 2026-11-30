import * as THREE from 'three';
// Das Promise endet erst nach der sichtbaren Landung, auch bei Hintergrundpausen.
function gleiten(model,start,ziel,render) {
  var elapsed=0,dauer=360,strecke=Math.hypot(ziel.x-start.x,ziel.z-start.z),hoehe=Math.min(.26,.1+strecke*.07);
  return new Promise(function(resolve){
    var loop=window.HogRuntimeActivity.animation(function(now,delta){
      elapsed+=delta;var t=Math.min(1,elapsed/dauer),weich=t*t*(3-2*t);
      model.position.set(THREE.MathUtils.lerp(start.x,ziel.x,weich),start.y+Math.sin(Math.PI*t)*hoehe,THREE.MathUtils.lerp(start.z,ziel.z,weich));render();
      if(t<1){return true;}model.position.set(ziel.x,ziel.y,ziel.z);render();resolve();return false;
    });loop.start();
  });
}
function bewege(figuren,felder,entfernen,render,from,to,piece,bewegt) {
  var model=figuren[from],ziel=felder[window.HogChessRules.name(to)],start;
  if(!model||!ziel||piece!==model.userData.schachFigur){return null;}
  if(figuren[to]&&figuren[to]!==model){entfernen(to);}start=model.position.clone();delete figuren[from];figuren[to]=model;bewegt[to]=true;
  return gleiten(model,start,new THREE.Vector3(ziel.x,0,ziel.z),render);
}
export function zugAnimation(figuren,felder,entfernen,render,state) {
  var eintrag=(state.moves||[])[(state.moves||[]).length-1],move=eintrag&&eintrag.move,bewegt={},animations=[],figur,main;
  if(move&&figuren[move.from]) {
    figur=figuren[move.from].userData.schachFigur;
    main=bewege(figuren,felder,entfernen,render,move.from,move.to,figur,bewegt);
    if(main){
      animations.push(main);
      if(move.ep){entfernen(move.to+(figur>0?-8:8));}
      if(move.castle==='K'){animations.push(bewege(figuren,felder,entfernen,render,move.to+1,move.to-1,state.board[move.to-1],bewegt));}
      if(move.castle==='Q'){animations.push(bewege(figuren,felder,entfernen,render,move.to-2,move.to+1,state.board[move.to+1],bewegt));}
    }
  }
  return { moved:bewegt,finished:Promise.all(animations),promotion:main&&move.promotion?move.to:null };
}
