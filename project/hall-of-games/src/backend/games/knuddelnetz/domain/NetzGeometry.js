// Dieselben exakten Slots verwendet der PNG-Renderer und die DOM-Projektion.
(function (root) {
  var SIZE=7, PAGE=1216, ORIGIN=48, PITCH=160, exits={};
  [1,3,5].forEach(function (at) {
    var horizontal=at===3?'R':'H',vertical=at===3?'H':'R';
    exits[at+':0']=horizontal; exits[(42+at)+':2']=horizontal;
    exits[(at*7)+':3']=vertical; exits[(at*7+6)+':1']=vertical;
  });
  function neighbor(cell,edge) {
    var x=cell%7,y=Math.floor(cell/7),dx=[0,1,0,-1][edge],dy=[-1,0,1,0][edge];
    return x+dx<0 || x+dx>=7 || y+dy<0 || y+dy>=7 ? -1 : cell+dx+dy*7;
  }
  function rect(cell) { return {left:(ORIGIN+cell%7*PITCH)/PAGE*100,top:(ORIGIN+Math.floor(cell/7)*PITCH)/PAGE*100,size:PITCH/PAGE*100}; }
  var api={size:SIZE,page:PAGE,origin:ORIGIN,pitch:PITCH,exits:exits,neighbor:neighbor,rect:rect,scoreSheet:{width:800,height:440,rowTop:15,rowHeight:70,valueX:720,valueY:12},
    centre:function (cell) { return cell%7>=2 && cell%7<=4 && Math.floor(cell/7)>=2 && Math.floor(cell/7)<=4; },
    label:function (cell) { return String.fromCharCode(65+cell%7)+(Math.floor(cell/7)+1); }};
  if (root.HOG) { root.HOG.game.NetzGeometry=api; } else { root.HogNetzGeometry=api; }
}(typeof window!=='undefined'?window:this));
