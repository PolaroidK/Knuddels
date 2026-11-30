(function(){
  var data=Client.pageData||{},profiles=data.profiles||[],ownId=data.userId,cards=document.getElementById('cards'),count=document.getElementById('count'),notice=document.getElementById('notice');
  var renderer=window.OnlyMenDiscover.createRenderer(document,{openProfile:function(){Client.sendEvent('openProfileEditor',{});},openInterest:function(userId){Client.sendEvent('openInterest',{targetId:userId});}});
  function visibleProfiles(){return profiles.filter(function(profile){return profile.userId!==ownId;});}
  function render(nextProfiles){
    var visible;
    profiles=nextProfiles||[];visible=visibleProfiles();
    count.textContent=visible.length===1?'1 Anzeige':visible.length+' Anzeigen';
    renderer.render(cards,visible);
  }
  document.getElementById('refreshProfiles').onclick=function(){notice.textContent='Suche neue Anzeigen …';Client.sendEvent('refreshProfiles',{});};
  Client.addEventListener('profilesUpdated',window.OnlyMenListTransfers.create('profiles',function(entries,message){render(entries);notice.textContent=message;}));
  Client.addEventListener('momentShown',function(event){notice.textContent=event.data.message||'';});
  render(profiles);
  Client.sendEvent('refreshProfiles',{});
}());
