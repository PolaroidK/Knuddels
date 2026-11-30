// Netze verbinden Ausgänge; Überführungen besitzen zwei getrennte innere Knoten.
HOG.game.createNetzNetworks=function (tiles,geometry) {
  function inspect(board) {
    var nodes=[],ports={},errors=[],centres=0;
    board.forEach(function (placed,cell) {
      if (!placed) { return; }
      var tile=tiles.get(placed[0]),edges=tiles.edges(placed[0],placed[1],!!placed[2]),groups={};
      if (geometry.centre(cell)) { centres+=1; }
      edges.forEach(function (kind,edge) {
        if (kind==='0') { return; }
        var group=tile.overpass?kind:'all',node=groups[group];
        if (node===undefined) { node=nodes.length; groups[group]=node; nodes.push({links:[],exits:0}); }
        ports[cell+':'+edge]=node;
      });
    });
    Object.keys(ports).forEach(function (key) {
      var parts=key.split(':'),cell=Number(parts[0]),edge=Number(parts[1]),other=geometry.neighbor(cell,edge),node=ports[key];
      if (other===-1) { if (geometry.exits[key]===tiles.edges(board[cell][0],board[cell][1],!!board[cell][2])[edge]) { nodes[node].exits+=1; } return; }
      var next=ports[other+':'+((edge+2)%4)];
      if (next===undefined) { errors.push([cell,edge]); }
      else { nodes[node].links.push(next); }
    });
    var seen={},networks=[];
    nodes.forEach(function (node,start) {
      if (seen[start]) { return; } var stack=[start],exits=0;seen[start]=true;
      while (stack.length) { var current=nodes[stack.pop()];exits+=current.exits;current.links.forEach(function (next) { if (!seen[next]) { seen[next]=true;stack.push(next); } }); }
      if (exits) { networks.push(exits); }
    });
    var points=networks.reduce(function (sum,count) { return sum+(count<2?0:count===12?45:(count-1)*4); },0);
    return {networks:points,exitGroups:networks,centres:centres,errors:errors.length,openEnds:errors};
  }
  return {inspect:inspect};
};
