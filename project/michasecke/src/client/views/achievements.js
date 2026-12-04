(function(M){
  M.renderAchievements=function(){
    var result=M.slicePage(M.store.achievements.achievements||[],'achievements',1),grid=M.byId('achievementGrid');
    M.clear(grid);
    if(!result.items.length)grid.appendChild(M.make('div','empty','Noch keine Erfolge vorhanden.'));
    result.items.forEach(function(item){grid.appendChild(makeAchievement(item))});
    M.pager({target:'achievementPager',key:'achievements',total:result.total,render:M.renderAchievements});
  };
  function makeAchievement(item){
    var card=M.make('article','card achievement'+(item.unlockedAt?' unlocked':'')),copy=M.make('div','achievementCopy'),badge=document.createElement('img');
    badge.className='badge';badge.src='assets/achievements/'+item.id+'.png';badge.alt='';
    card.appendChild(badge);
    copy.appendChild(M.make('h3','',item.title));
    copy.appendChild(M.make('div','muted',item.description));
    copy.appendChild(M.make('time','',item.unlockedAt?'Freigeschaltet: '+M.formatDate(item.unlockedAt):'Noch gesperrt · '+((item.progress&&item.progress.label)||'Fortschritt noch unbekannt')));
    if(!item.unlockedAt)appendProgress(copy,item);
    card.appendChild(copy);return card;
  }
  function appendProgress(copy,item){
    var data=item.progress||{},current=Number(data.current),target=Number(data.target),bar;
    if(!isFinite(current)||!isFinite(target)||current<0||target<=0)return;
    bar=document.createElement('progress');bar.max=target;bar.value=Math.min(current,target);
    bar.setAttribute('aria-label',item.title+': '+(data.label||current+' / '+target));
    copy.appendChild(bar);
  }
})(window.MichaseckeClient);
