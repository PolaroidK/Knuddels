// Dieselben maßhaltigen Steinflächen für PNG-Generator und Tischgeometrie.
(function (root) {
  var geometry={unit:50,gap:2,worldWidth:960,left:80,right:880,startY:140,minHeight:280,
    png:{width:280,height:560,radius:22,pipRadius:20},pips:{0:[],1:[[1,1]],2:[[0,0],[2,2]],3:[[0,0],[1,1],[2,2]],4:[[0,0],[2,0],[0,2],[2,2]],5:[[0,0],[2,0],[1,1],[0,2],[2,2]],6:[[0,0],[2,0],[0,1],[2,1],[0,2],[2,2]]}};
  root.HogDominoGeometry=geometry;
}(typeof window!=='undefined'?window:this));
