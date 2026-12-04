// Eine verschiebbare PNG-Spielfläche; die Kette bleibt unabhängig von ihrer Kamera maßhaltig.
(function () {
  function create(viewport,world) {
    var engine=HogDominoLayout.create(HogDominoTiles,HogDominoGeometry),nodes={},model=null,scale=1,zoom=1,offsetY=0;
    function render(state) {
      model=engine.layout(state.chain);scale=Math.max(.82,Math.min(1,viewport.clientWidth/model.width))*zoom;
      var height=Math.max(model.height*scale,viewport.clientHeight);offsetY=(height-model.height*scale)/2;
      world.style.width=(model.width*scale)+'px';world.style.height=height+'px';
      var present={};model.slots.forEach(function (slot) {
        var node=nodes[slot.id],key=slot.tile+':'+slot.angle;present[slot.id]=true;
        if (!node) { node=document.createElement('div');node.className='domino-chain-tile';node.dataset.piece=String(slot.id);world.appendChild(node);nodes[slot.id]=node; }
        if (node.dataset.image!==key) { node.textContent='';node.appendChild(HogDominoImages.image(slot.tile,slot.angle));node.dataset.image=key; }
        node.style.left=((slot.x-slot.w/2)*scale)+'px';node.style.top=((slot.y-slot.h/2)*scale+offsetY)+'px';node.style.width=(slot.w*scale)+'px';node.style.height=(slot.h*scale)+'px';
        node.dataset.angle=String(slot.angle);node.setAttribute('role','img');node.setAttribute('aria-label','Stein '+HogDominoTiles.label(slot.tile));
      });
      Object.keys(nodes).forEach(function (key) { if (!present[key]) { nodes[key].remove();delete nodes[key]; } });return model;
    }
    function pan(side,animate,done) {
      if (!model) { if (done) { done(); }return; }
      var point=model[side],left=Math.max(0,Math.min(world.clientWidth-viewport.clientWidth,point.x*scale-viewport.clientWidth/2));
      var top=Math.max(0,Math.min(world.clientHeight-viewport.clientHeight,point.y*scale+offsetY-viewport.clientHeight/2));
      var startLeft=viewport.scrollLeft,startTop=viewport.scrollTop,started=null;
      var reduced=window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!animate || reduced || Math.abs(startLeft-left)+Math.abs(startTop-top)<2) { viewport.scrollLeft=left;viewport.scrollTop=top;if (done) { done(); }return; }
      function frame(now) {
        if (started===null) { started=now; }var t=Math.min(1,(now-started)/180),ease=1-Math.pow(1-t,3);
        viewport.scrollLeft=startLeft+(left-startLeft)*ease;viewport.scrollTop=startTop+(top-startTop)*ease;
        if (t<1) { window.requestAnimationFrame(frame); }else if (done) { done(); }
      }
      window.requestAnimationFrame(frame);
    }
    function positions() {
      var result={};Object.keys(nodes).forEach(function (key) { var node=nodes[key];result[key]={x:parseFloat(node.style.left)+parseFloat(node.style.width)/2,y:parseFloat(node.style.top)+parseFloat(node.style.height)/2,angle:Number(node.dataset.angle)}; });return result;
    }
    return {render:render,pan:pan,positions:positions,node:function (id) { return nodes[id]; },scale:function () { return scale; },
      zoom:function (value,state) { zoom=Number(value) || 1;render(state);pan('right',false); },viewport:viewport};
  }
  window.HogDominoBoard={create:create};
}());
