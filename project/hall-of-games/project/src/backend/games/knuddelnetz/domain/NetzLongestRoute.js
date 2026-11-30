// Exakter längster einfacher Weg pro Streckenart; ein Feld zählt höchstens einmal.
HOG.game.createNetzLongestRoute=function (tiles,geometry) {
  return function (board,kind) {
    var fields=[],index={},edges=[],links=[],seen={},best=0;
    board.forEach(function (placed,cell) { if (!placed) { return; } var sides=tiles.edges(placed[0],placed[1],!!placed[2]);if (sides.indexOf(kind)<0) { return; } index[cell]=fields.length;fields.push(cell);edges.push(sides); });
    fields.forEach(function (cell,i) { links[i]=[];edges[i].forEach(function (value,edge) { var next=geometry.neighbor(cell,edge),j=index[next];if (value===kind && j!==undefined && edges[j][(edge+2)%4]===kind) { links[i].push(j); } }); });
    function reach(at,visited) { var queue=[at],found={},count=0;found[at]=true;while (queue.length) { var n=queue.pop();count+=1;links[n].forEach(function (next) { if (!visited[next] && !found[next]) { found[next]=true;queue.push(next); } }); }return count; }
    function diameter(component) {
      function far(start) { var queue=[start],distance={};distance[start]=1;var last=start;while (queue.length) { last=queue.shift();links[last].forEach(function (next) { if (!distance[next]) { distance[next]=distance[last]+1;queue.push(next); } }); }return {at:last,length:distance[last]}; }
      return far(far(component[0]).at).length;
    }
    fields.forEach(function (_,start) {
      if (seen[start]) { return; } var component=[],queue=[start],connections=0;seen[start]=true;
      while (queue.length) { var node=queue.pop();component.push(node);connections+=links[node].length;links[node].forEach(function (next) { if (!seen[next]) { seen[next]=true;queue.push(next); } }); }
      if (component.length<=best) { return; }
      if (connections===2*(component.length-1)) { best=Math.max(best,diameter(component));return; }
      if (component.every(function (at) { return links[at].length===2; })) { best=component.length;return; }
      var visited=[],memo={};
      function walk(at,length,mask) {
        if (length>best) { best=length; } if (best===component.length) { return; }
        var key=at+':'+mask;if (memo[key]) { return; }memo[key]=true;
        if (length+reach(at,visited)-1<=best) { return; }
        links[at].forEach(function (next) { if (!visited[next]) { visited[next]=true;walk(next,length+1,mask+Math.pow(2,next));visited[next]=false; } });
      }
      component.forEach(function (at) { visited[at]=true;walk(at,1,Math.pow(2,at));visited[at]=false; });
    });
    return best;
  };
};
