// Reine Anschlussprüfung; Vorschau und Serverentscheidung folgen demselben Vertrag.
(function (root) {
  function create(tiles,geometry) {
    function check(board,id,cell,rotation,mirrored) {
      var connected=false,edges,edge,other,adjacent,outside;
      if (!Array.isArray(board) || board.length!==49 || typeof cell!=='number' || Math.floor(cell)!==cell || cell<0 || cell>=49 || board[cell]) { return {error:'Dieses Feld ist nicht frei.'}; }
      if (!tiles.get(id) || typeof rotation!=='number' || !isFinite(rotation) || Math.floor(rotation)!==rotation || rotation<0 || rotation>3 || typeof mirrored!=='boolean') { return {error:'Diese Ausrichtung ist ungültig.'}; }
      edges=tiles.edges(id,rotation,mirrored);
      for (edge=0;edge<4;edge+=1) {
        other=geometry.neighbor(cell,edge);
        if (other===-1) {
          outside=geometry.exits[cell+':'+edge];
          if (outside && edges[edge]!=='0' && outside!==edges[edge]) { return {error:'Straße und Schiene passen an diesem Ausgang nicht zusammen.'}; }
          if (outside===edges[edge]) { connected=true; }
        } else if (board[other]) {
          adjacent=tiles.edges(board[other][0],board[other][1],!!board[other][2])[(edge+2)%4];
          if (edges[edge]!=='0' && adjacent!=='0') {
            if (edges[edge]!==adjacent) { return {error:'Straße und Schiene dürfen nur in einem Bahnhof wechseln.'}; }
            connected=true;
          }
        }
      }
      return connected ? {valid:true} : {error:'Verbinde das Teil mit einem passenden Ausgang oder einer vorhandenen Strecke.'};
    }
    function moves(board,id) {
      var result=[];
      tiles.orientations(id).forEach(function (orientation) { for (var cell=0;cell<49;cell+=1) {
        if (check(board,id,cell,orientation.rotation,orientation.mirrored).valid) { result.push({tile:id,cell:cell,rotation:orientation.rotation,mirrored:orientation.mirrored}); }
      } });
      return result;
    }
    return {check:check,moves:moves};
  }
  if (root.HOG) { root.HOG.game.createNetzPlacement=create; } else { root.HogNetzPlacement=create; }
}(typeof window!=='undefined'?window:this));
