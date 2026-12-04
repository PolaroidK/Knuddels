// PNG-Draufsichten werden ausschließlich proportional gedreht und skaliert.
(function () {
  function image(id,angle,back) {
    var rotation=((angle || 0)%360+360)%360,horizontal=rotation===90 || rotation===270,node=document.createElement('img');
    node.src=HogAssetUrl('assets/tiles/'+(back?'back':'stone-'+id)+(horizontal?'-h':'')+'.png');node.alt='';node.draggable=false;
    var turn=horizontal?(rotation===90?180:0):rotation;node.style.transform='rotate('+turn+'deg)';return node;
  }
  window.HogDominoImages={image:image};
}());
