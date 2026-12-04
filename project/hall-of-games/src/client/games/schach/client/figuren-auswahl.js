import * as THREE from 'three';
export function auswahl(canvas, camera, scene, felder, waehlen) {
  var start, moved=false, ray=new THREE.Raycaster(),point=new THREE.Vector2(),plane=new THREE.Plane(new THREE.Vector3(0,1,0),0),hit=new THREE.Vector3();
  canvas.addEventListener('pointerdown',function(event){start=[event.clientX,event.clientY];moved=false;});
  canvas.addEventListener('pointermove',function(event){if(start&&Math.hypot(event.clientX-start[0],event.clientY-start[1])>6){moved=true;}});
  canvas.addEventListener('touchstart',function(event){if(event.touches.length>1){moved=true;start=null;}},{passive:true});
  canvas.addEventListener('click',function(event){
    if(moved){start=null;return;}start=null;
    var box=canvas.getBoundingClientRect(),best,distance=Infinity;point.x=(event.clientX-box.left)/box.width*2-1;point.y=-(event.clientY-box.top)/box.height*2+1;
    ray.setFromCamera(point,camera);if(!ray.ray.intersectPlane(plane,hit)){return;}
    Object.keys(felder).forEach(function(feld){var p=felder[feld],d=Math.hypot(hit.x-p.x,hit.z-p.z);if(d<distance){best=feld;distance=d;}});
    if(distance<.62){waehlen(window.HogChessRules.index(best));}
  });return scene;
}
