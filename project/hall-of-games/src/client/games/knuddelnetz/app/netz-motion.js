// Dieselbe Einsetzbewegung für beide Seiten; gemeinsame physikalische Würfelarena.
(function () {
  HogDiceArena.registerSet('netz',{basePath:'assets/dice/',prefix:'route-',colours:['white','red'],fallback:'white'});
  function roll(values,done) {
    HogDiceArena.roll({sound:true,board:document.getElementById('dice-stage'),tray:document.getElementById('dice-tray'),values:values,colours:['white','white','white','red'],set:'netz',area:{x:0,y:0,w:1,h:1},speed:6,throwMs:300,staggerMs:10,holdMs:80,collectMs:140,collectStaggerMs:20,onDone:function () {
      Array.prototype.forEach.call(document.querySelectorAll('#dice-tray .hog-dice-tray__slot'),function (slot,index) { slot.setAttribute('aria-label','Streckenwürfel '+(index+1)+': '+HogNetzTiles.get(HogNetzTiles.face(index,values[index])).name); });done();
    }});
  }
  function place(state,event,done) {
    var root=document.getElementById(event.seat===state.you?'board':'rival-board'),target=root.querySelector('[data-field="'+event.cell+'"]');
    var reduced=window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!target || reduced || !target.animate) { done();return; }
    var tile=HogNetzBoard.image([event.tile,event.rotation,event.mirrored?1:0]),box=target.getBoundingClientRect();
    var source=document.querySelector('[data-source="'+event.source+'"]'),start=source && event.seat===state.you?source.getBoundingClientRect():box;
    tile.className='netz-flight';tile.style.cssText='position:fixed;left:'+box.left+'px;top:'+box.top+'px;width:'+box.width+'px;height:'+box.height+'px;z-index:800;pointer-events:none';tile.setAttribute('aria-hidden','true');document.body.appendChild(tile);
    var rotation='rotate('+(event.rotation*90)+'deg) scaleX('+(event.mirrored?-1:1)+')';
    tile.animate([{transform:'translate('+(start.left-box.left)+'px,'+(start.top-box.top)+'px) '+rotation+' scale(1.15)',opacity:.7},{transform:rotation+' scale(1)',opacity:1}],{duration:240,easing:'ease-out',fill:'forwards'}).finished.catch(function () {}).then(function () {
      tile.remove();target.animate([{filter:'brightness(1.5)'},{filter:'brightness(1)'}],{duration:180});done();
    });
  }
  function play(state,event,done) {
    if (event.type==='round') { roll(event.dice,done); }
    else if (event.type==='place') { place(state,event,done); }
    else { done(); }
  }
  window.HogNetzMotion={roll:roll,play:play};
}());
