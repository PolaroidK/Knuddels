(function(M){
  var artworkWidth=1024,artworkHeight=372,feetFraction=183/192,edgeGap=12;
  // Maßstab und Auflagepunkte folgen den Möbeln im Panorama; die Fensterpose sitzt weiter hinten.
  var poses={
    sleepy:{left:494,ground:222,width:68},
    curious:{left:528,ground:222,width:76},
    delighted:{left:227,ground:206,width:60},
    mischievous:{left:493,ground:224,width:88}
  };
  var activeScene,activeCat,activeMood,observer;
  M.catPlacement={calculate:calculate,update:update};

  function calculate(width,height,mood){
    if(width<=0||height<=0)return null;
    var pose=poses[mood]||poses.sleepy,scale=Math.max(width/artworkWidth,height/artworkHeight);
    var artWidth=artworkWidth*scale,artHeight=artworkHeight*scale;
    var left=(width-artWidth)/2,top=(height-artHeight)*.56,catWidth=pose.width*scale;
    // Schmale Ansichten zeigen den zum Standort passenden Bildausschnitt.
    left=Math.max(left,edgeGap-pose.left*scale);
    left=Math.min(left,width-edgeGap-(pose.left+pose.width)*scale);
    left=Math.max(width-artWidth,Math.min(0,left));
    var catHeight=catWidth*3/4,catTop=top+pose.ground*scale-catHeight*feetFraction;
    return {left:left+pose.left*scale,bottom:height-catTop-catHeight,width:catWidth,
      pan:artWidth===width?.5:left/(width-artWidth)};
  }

  function update(scene,cat,mood){
    activeCat=cat;activeMood=mood;
    if(scene!==activeScene){
      if(observer)observer.disconnect();
      activeScene=scene;
      if(window.ResizeObserver){observer=new window.ResizeObserver(place);observer.observe(scene)}
    }
    place();
  }

  function place(){
    if(!activeScene||!activeCat)return;
    var layout=calculate(activeScene.clientWidth,activeScene.clientHeight,activeMood);
    if(!layout)return;
    activeCat.style.setProperty('--cat-left',layout.left+'px');
    activeCat.style.setProperty('--cat-bottom',layout.bottom+'px');
    activeCat.style.setProperty('--cat-width',layout.width+'px');
    var backdrop=activeScene.querySelector('.roomBackdrop');
    if(backdrop)backdrop.style.objectPosition=(layout.pan*100)+'% 56%';
  }
  window.addEventListener('resize',place);
})(window.MichaseckeClient);
