// Einziger Doppel-Sechser-Katalog für Regeln, Client und PNG-Erzeugung.
(function (root) {
  var tiles=[];
  for (var a=0;a<=6;a+=1) { for (var b=a;b<=6;b+=1) { tiles.push({id:tiles.length,a:a,b:b}); } }
  var api={list:function () { return tiles.map(function (tile) { return {id:tile.id,a:tile.a,b:tile.b}; }); },
    get:function (id) { return typeof id==='number' && Math.floor(id)===id?tiles[id] || null:null; },
    label:function (id) { var tile=api.get(id);return tile?tile.a+' und '+tile.b:'Verdeckter Stein'; },
    total:function (id) { var tile=api.get(id);return tile?tile.a+tile.b:0; }};
  if (root.HOG) { root.HOG.game.DominoTiles=api; } else { root.HogDominoTiles=api; }
}(typeof window!=='undefined'?window:this));
