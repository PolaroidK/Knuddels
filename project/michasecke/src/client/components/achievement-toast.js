(function(M){
  var timer=null;
  M.showAchievementToast=function(ids){var unlocked=ids||[],titles=[];(M.store.achievements.achievements||[]).forEach(function(item){if(unlocked.indexOf(item.id)>=0)titles.push(item.title)});if(!titles.length)return;M.byId('achievementToastTitle').textContent=unlocked.length===1?'Erfolg freigeschaltet!':unlocked.length+' Erfolge freigeschaltet!';M.byId('achievementToastText').textContent=titles.join(' · ');M.byId('achievementToast').hidden=false;if(timer)window.clearTimeout(timer);timer=window.setTimeout(function(){M.byId('achievementToast').hidden=true},4500)};
})(window.MichaseckeClient);
