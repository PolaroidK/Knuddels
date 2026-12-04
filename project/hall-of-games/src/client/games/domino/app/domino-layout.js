// Eine nicht verzweigte physische Kette: Anschlüsse liegen auf der passenden Steinhälfte.
(function () {
  function create(tiles,g) {
    function shape(piece,direction) {
      var tile=tiles.get(piece.tile),double=tile.a===tile.b,vertical=direction.y!==0;
      var angle=vertical?0:direction.x>0?-90:90;
      if (double) { angle+=90; } else if (piece.left!==tile.a) { angle+=180; }
      return {w:g.unit*(double===vertical?2:1),h:g.unit*(double===vertical?1:2),angle:angle,double:double};
    }
    function rectangle(piece,direction,x,y) {
      var size=shape(piece,direction);return {id:piece.id,tile:piece.tile,left:piece.left,right:piece.right,x:x,y:y,w:size.w,h:size.h,angle:size.angle,double:size.double,direction:direction};
    }
    function bounds(slot) { return {left:slot.x-slot.w/2,right:slot.x+slot.w/2,top:slot.y-slot.h/2,bottom:slot.y+slot.h/2}; }
    function port(slot,direction,end) {
      var centre={x:slot.x,y:slot.y};
      if (!slot.double) { centre.x+=slot.direction.x*g.unit*.5*(end===false?-1:1);centre.y+=slot.direction.y*g.unit*.5*(end===false?-1:1); }
      var reach=slot.double?(direction.x?slot.w:slot.h)/2:g.unit/2;
      return {x:centre.x+direction.x*reach,y:centre.y+direction.y*reach};
    }
    function attach(previous,piece,direction) {
      var contact=port(previous,direction),size=shape(piece,direction),reach=(direction.x?size.w:size.h)/2+g.gap;
      return rectangle(piece,direction,contact.x+direction.x*reach,contact.y+direction.y*reach);
    }
    function intersects(a,b) {
      var x=bounds(a),y=bounds(b);return x.left<y.right-.01 && x.right>y.left+.01 && x.top<y.bottom-.01 && x.bottom>y.top+.01;
    }
    function layout(chain) {
      var slots=[],direction={x:1,y:0},inward=null,rowBottom=0;
      chain.forEach(function (piece,index) {
        var previous=slots[index-1],slot,candidate,box;
        if (!previous) { var size=shape(piece,direction);slot=rectangle(piece,direction,g.left+size.w/2,g.startY); }
        else if (direction.x) {
          candidate=attach(previous,piece,direction);box=bounds(candidate);
          if (box.left<g.left || box.right>g.right) { inward={x:-direction.x,y:0};direction={x:0,y:1};slot=attach(previous,piece,direction); }
          else { slot=candidate; }
        } else {
          candidate=attach(previous,piece,inward);box=bounds(candidate);
          if (candidate.y-g.unit>=rowBottom+g.gap && !slots.some(function (old) { return intersects(candidate,old); })) { direction=inward;slot=candidate;rowBottom=0; }
          else { slot=attach(previous,piece,direction); }
        }
        if (direction.x) { rowBottom=Math.max(rowBottom,bounds(slot).bottom); }
        slots.push(slot);
      });
      if (slots.length && slots.every(function (slot) { return slot.direction.y===0; })) {
        var offset=(g.worldWidth-bounds(slots[slots.length-1]).right-bounds(slots[0]).left)/2;
        slots.forEach(function (slot) { slot.x+=offset; });
      }
      var last=slots[slots.length-1],first=slots[0],height=Math.max(g.minHeight,slots.reduce(function (max,slot) { return Math.max(max,bounds(slot).bottom+64); },0));
      return {slots:slots,width:g.worldWidth,height:height,left:first?port(first,{x:-1,y:0},false):{x:g.left,y:g.startY},right:last?port(last,last.direction):{x:g.left,y:g.startY}};
    }
    return {layout:layout,bounds:bounds,port:port,intersects:intersects};
  }
  window.HogDominoLayout={create:create};
}());
