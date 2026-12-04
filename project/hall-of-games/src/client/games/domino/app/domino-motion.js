// Physische Steinbewegung und Reflow werden abgeschlossen, bevor das Journal weiterläuft.
(function () {
  function reduced() { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function fly(image,source,target,angle,done) {
    var start=source.getBoundingClientRect(),end=target.getBoundingClientRect(),horizontal=Math.abs(angle)%180===90;
    var width=horizontal?end.height:end.width,height=horizontal?end.width:end.height,x=end.left+end.width/2,y=end.top+end.height/2;
    image.className='domino-flight';image.style.cssText='position:fixed;left:'+(x-width/2)+'px;top:'+(y-height/2)+'px;width:'+width+'px;height:'+height+'px;z-index:900;pointer-events:none';document.body.appendChild(image);
    if (reduced() || !image.animate) { image.remove();done();return; }
    var dx=start.left+start.width/2-x,dy=start.top+start.height/2-y,scale=Math.min(start.width/width,start.height/height);
    image.animate([{transform:'translate('+dx+'px,'+dy+'px) rotate(0deg) scale('+scale+')',opacity:.7},{transform:'translate(0,0) rotate('+angle+'deg) scale(1)',opacity:1}],{duration:240,easing:'cubic-bezier(.2,.7,.2,1)',fill:'forwards'}).finished.catch(function () {}).then(function () { image.remove();done(); });
  }
  function play(view,state,event,done) {
    var cue=(event.type==='place' || event.type==='draw') && window.HogSound && HogSound.cue('piece-place');
    function finish() { if (cue) { cue(); }done(); }
    if (event.type==='place') {
      var before=view.board.positions(),future=JSON.parse(JSON.stringify(state));HogDominoProjection.apply(future,event);
      var layout=view.board.render(future),target=view.board.node(event.piece.id),source=event.seat===0?view.handButton(event.piece.tile):view.actor(event.seat),slot;
      Object.keys(before).forEach(function (id) {
        var node=view.board.node(id),after=view.board.positions()[id];if (!node || !after || !node.animate || reduced()) { return; }
        node.animate([{transform:'translate('+(before[id].x-after.x)+'px,'+(before[id].y-after.y)+'px) rotate('+(before[id].angle-after.angle)+'deg)'},{transform:'none'}],{duration:240,easing:'ease-out'});
      });
      slot=layout.slots.filter(function (item) { return item.id===event.piece.id; })[0];target.style.visibility='hidden';if (event.seat===0 && source) { source.style.visibility='hidden'; }
      view.board.pan(event.side==='left'?'left':'right',true,function () {
        if (!source) { target.style.visibility='';finish();return; }
        fly(HogDominoImages.image(event.piece.tile),source,target,slot.angle,function () { target.style.visibility='';if (source) { source.style.visibility=''; }finish(); });
      });
    } else if (event.type==='draw') {
      var stock=document.getElementById('stock-image'),destination=event.seat===0?document.getElementById('draw-target'):view.actor(event.seat);
      if (event.seat===0) { var hand=document.getElementById('hand');hand.scrollLeft=hand.scrollWidth; }
      if (!destination) { finish();return; }fly(HogDominoImages.image(null,0,true),stock,destination,0,finish);
    } else if (event.type==='pass') {
      var elapsed=0,wait=HogRuntimeActivity.animation(function (now,delta) { elapsed+=delta;if (elapsed<360) { return true; }done();return false; });wait.start();
    } else { done(); }
  }
  window.HogDominoMotion={play:play};
}());
