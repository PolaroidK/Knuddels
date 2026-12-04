// Einziger Katalog der Grundspiel-Strecken. Kantenfolge: Norden, Osten, Süden, Westen.
(function (root) {
  var tiles = [
    {id:0,name:'Straße gerade',edges:'H0H0'},
    {id:1,name:'Straßenkurve',edges:'HH00'},
    {id:2,name:'Straßenabzweigung',edges:'HH0H'},
    {id:3,name:'Schiene gerade',edges:'R0R0'},
    {id:4,name:'Schienenkurve',edges:'RR00'},
    {id:5,name:'Schienenabzweigung',edges:'RR0R'},
    {id:6,name:'Überführung',edges:'RHRH',overpass:true},
    {id:7,name:'Bahnhof gerade',edges:'H0R0',station:true},
    {id:8,name:'Bahnhofkurve',edges:'HR00',station:true},
    {id:9,name:'Straßenkreuz',edges:'HHHH',special:true},
    {id:10,name:'Schienenkreuz',edges:'RRRR',special:true},
    {id:11,name:'Bahnhof mit drei Straßen',edges:'HHHR',station:true,special:true},
    {id:12,name:'Bahnhof mit drei Schienen',edges:'RRRH',station:true,special:true},
    {id:13,name:'Bahnhof mit benachbarten Straßen',edges:'HHRR',station:true,special:true},
    {id:14,name:'Bahnhof mit gegenüberliegenden Straßen',edges:'HRHR',station:true,special:true}
  ];
  function tile(id) { return typeof id==='number' && Math.floor(id)===id ? tiles[id] || null : null; }
  function edges(id, rotation, mirrored) {
    var entry=tile(id), result=entry && entry.edges.split(''), turn;
    if (!result) { return null; }
    if (mirrored) { result=[result[0],result[3],result[2],result[1]]; }
    for (turn=0;turn<rotation;turn+=1) { result.unshift(result.pop()); }
    return result;
  }
  function orientations(id) {
    var found={}, result=[];
    [false,true].forEach(function (mirror) { for (var rotation=0;rotation<4;rotation+=1) {
      var key=edges(id,rotation,mirror).join('');
      if (!found[key]) { found[key]=true; result.push({rotation:rotation,mirrored:mirror,edges:key}); }
    } });
    return result;
  }
  var api={list:function () { return tiles.slice(); },get:tile,edges:edges,orientations:orientations,
    face:function (die,value) { return die===3 ? 6+Math.floor((value-1)/2) : value-1; },specials:[9,10,11,12,13,14]};
  if (root.HOG) { root.HOG.game.NetzTiles=api; } else { root.HogNetzTiles=api; }
}(typeof window!=='undefined'?window:this));
