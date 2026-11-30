(function(){
  var state=window.OnlyMenInterestState.create(Client.pageData),renderer=window.OnlyMenInterestRenderer.create(document),target=state.target();
  renderer.render(target,state.hasTarget());
  document.getElementById('openDiscover').onclick=function(){Client.sendEvent('openLounge',{});};
  document.getElementById('sendInterest').onclick=function(){
    renderer.setSending(true);renderer.notice('Interesse wird übermittelt …');
    Client.sendEvent('showInterest',{targetId:target.userId});
  };
  Client.addEventListener('interestResult',function(event){renderer.setSending(false);renderer.notice(event.data.message||'');});
}());
