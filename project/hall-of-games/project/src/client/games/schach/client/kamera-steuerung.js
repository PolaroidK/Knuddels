import * as THREE from 'three';

// Rahmt die tatsächlich geladenen Modelle ein; Blickwechsel erhalten die eigene Spielseite.
export function kameraSteuerung(canvas, camera, render) {
  var ziel = new THREE.Vector3(0, .2, 0), azimut = 0, hoehe = 44, radius = 18, schwarz = false, grenzen = null, standard = true, drag, touch;
  function startHoehe() { return canvas.clientWidth < 480 ? 54 : 44; }
  function stellen(distance) {
    var e = THREE.MathUtils.degToRad(hoehe);
    camera.position.set(Math.sin(azimut) * Math.cos(e) * distance, Math.sin(e) * distance, Math.cos(azimut) * Math.cos(e) * distance);
    camera.lookAt(ziel); camera.updateMatrixWorld(true);
  }
  function passt(distance) {
    var point = new THREE.Vector3(), fits = true; stellen(distance);
    [grenzen.min.x, grenzen.max.x].forEach(function (x) {
      [grenzen.min.y, grenzen.max.y].forEach(function (y) {
        [grenzen.min.z, grenzen.max.z].forEach(function (z) {
          point.set(x,y,z).project(camera);
          if (Math.abs(point.x) > .92 || Math.abs(point.y) > .92 || point.z < -1 || point.z > 1) { fits = false; }
        });
      });
    });
    return fits;
  }
  function abstand() {
    if (!grenzen) { return 18; }
    var low = 8, high = 40, middle;
    for (var i=0;i<16;i++) { middle=(low+high)/2; if (passt(middle)) { high=middle; } else { low=middle; } }
    return high;
  }
  function zeichnen() { stellen(radius); render(); }
  function reset(side) { if (typeof side === 'boolean') { schwarz=side; } standard=true; azimut=schwarz ? Math.PI : 0; hoehe=startHoehe(); radius=abstand(); zeichnen(); }
  function delta(x,y) { standard=false; azimut+=x*.012; hoehe=THREE.MathUtils.clamp(hoehe-y*.18,20,78); radius=Math.max(radius,abstand()); zeichnen(); }
  canvas.addEventListener('pointerdown',function(event){ drag=[event.clientX,event.clientY]; canvas.setPointerCapture(event.pointerId); });
  canvas.addEventListener('pointermove',function(event){ if(!drag){return;} delta(event.clientX-drag[0],event.clientY-drag[1]); drag=[event.clientX,event.clientY]; });
  ['pointerup','pointercancel'].forEach(function(name){canvas.addEventListener(name,function(){drag=null;});});
  canvas.addEventListener('wheel',function(event){standard=false;radius=THREE.MathUtils.clamp(radius+event.deltaY*.008,8,40);zeichnen();event.preventDefault();},{passive:false});
  canvas.addEventListener('touchstart',function(event){if(event.touches.length===2){drag=null;touch=Math.abs(event.touches[0].clientX-event.touches[1].clientX);}},{passive:true});
  canvas.addEventListener('touchmove',function(event){if(touch&&event.touches.length===2){standard=false;var next=Math.abs(event.touches[0].clientX-event.touches[1].clientX);radius=THREE.MathUtils.clamp(radius+(touch-next)*.02,8,40);touch=next;zeichnen();}},{passive:true});
  canvas.addEventListener('touchend',function(){touch=null;});
  return { action:function(name){if(name==='reset'){reset();}else if(name==='left'){delta(-35,0);}else if(name==='right'){delta(35,0);}else{delta(0,name==='up'?-25:25);}},
    reset:reset, resize:function(){if(standard){hoehe=startHoehe();radius=abstand();}zeichnen();}, frame:function(box){grenzen=box.clone();ziel.copy(box.getCenter(new THREE.Vector3()));ziel.y=Math.max(.2,Math.min(.7,ziel.y*.5));reset();} };
}
