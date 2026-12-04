// Maßhaltige DOM-Projektion über dem vollständig gerenderten Brett-PNG.
(function () {
  var geometry=HogNetzGeometry,tiles=HogNetzTiles;
  function image(tile,className) {
    var node=document.createElement('img');node.src=HogAssetUrl('assets/tiles/route-'+tile[0]+'.png');node.alt='';node.className=className || 'netz-tile';
    node.style.transform='rotate('+(tile[1]*90)+'deg) scaleX('+(tile[2]?-1:1)+')';return node;
  }
  function create(root,choose,mini) {
    var cells=[],markers=document.createElement('div');markers.className='netz-errors';
    for (var field=0;field<49;field+=1) { (function (cell) {
      var node=document.createElement(choose?'button':'div'),rect=geometry.rect(cell);
      node.className='netz-cell';if (choose) { node.type='button';node.onclick=function () { choose(cell); }; }
      node.dataset.field=String(cell);node.style.left=rect.left+'%';node.style.top=rect.top+'%';node.style.width=rect.size+'%';node.style.height=rect.size+'%';
      if (choose) {
        node.tabIndex=cell===0?0:-1;
        node.addEventListener('keydown',function (event) {
          var direction={ArrowUp:0,ArrowRight:1,ArrowDown:2,ArrowLeft:3}[event.key],next=cell;
          if (direction===undefined) { return; }event.preventDefault();
          do { next=geometry.neighbor(next,direction); } while (next>=0 && cells[next].disabled);
          if (next>=0) { cells.forEach(function (entry) { entry.tabIndex=-1; });cells[next].tabIndex=0;cells[next].focus(); }
        });
      }
      root.appendChild(node);cells.push(node);
    }(field)); }
    root.appendChild(markers);
    function render(player,selection,locked) {
      cells.forEach(function (node,cell) {
        var tile=player.board[cell],key=tile?tile.join(':'):'',preview=!tile && selection && selection.cell===cell,legal=false;
        if (node.dataset.tile!==key) { node.textContent='';if (tile) { node.appendChild(image(tile)); }node.dataset.tile=key; }
        var oldPreview=node.querySelector('.netz-preview');if (oldPreview) { oldPreview.remove(); }
        if (selection && selection.tile!==null && !tile && !locked) { legal=HogNetzPlacement(tiles,geometry).check(player.board,selection.tile,cell,selection.rotation,selection.mirrored).valid; }
        node.className='netz-cell'+(legal?' legal':'')+(preview?' chosen':'');
        if (preview && selection.tile!==null) { node.appendChild(image([selection.tile,selection.rotation,selection.mirrored?1:0],'netz-tile netz-preview'));if (!legal) { node.classList.add('invalid'); } }
        if (choose) { node.disabled=locked || player.ready || !!tile;node.setAttribute('aria-label','Feld '+geometry.label(cell)+(tile?', '+tiles.get(tile[0]).name+', Runde '+tile[3]:legal?', gültiger Anschluss':', frei'));node.setAttribute('aria-pressed',preview?'true':'false'); }
      });
      markers.textContent='';
      if (choose && !cells.some(function (node) { return node.tabIndex===0 && !node.disabled; })) { var first=cells.filter(function (node) { return !node.disabled; })[0];if (first) { first.tabIndex=0; } }
      if (!mini) { (player.score && player.score.openEnds || []).forEach(function (end) {
        var marker=document.createElement('img'),rect=geometry.rect(end[0]),dx=[.5,.93,.5,.07][end[1]],dy=[.07,.5,.93,.5][end[1]];
        marker.src=HogAssetUrl('assets/open-end.png');marker.alt='Offenes Ende an Feld '+geometry.label(end[0])+', '+['Nord','Ost','Süd','West'][end[1]];
        marker.style.left=(rect.left+rect.size*dx)+'%';marker.style.top=(rect.top+rect.size*dy)+'%';markers.appendChild(marker);
      }); }
    }
    return {render:render,cell:function (field) { return cells[field]; }};
  }
  window.HogNetzBoard={create:create,image:image};
}());
