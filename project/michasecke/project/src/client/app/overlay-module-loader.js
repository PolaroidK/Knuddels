(function(){
  var version='1.0',index=0,paths=[
    'state/panel-state.js','state/guestbook-state.js','app/channel-theme.js','components/dom.js','components/artwork.js','components/pagination.js',
    'templates/polaroids-template.js','templates/today-template.js','templates/visitors-template.js','templates/guestbook-template.js','templates/achievements-template.js',
    'api/transport.js','app/overlay-navigation.js','views/polaroids.js','views/today.js','views/visitors.js','views/guestbook.js','views/achievements.js',
    'interactions/polaroid-interactions.js','interactions/guestbook-interactions.js','interactions/today-interactions.js','api/overlay-events.js','app/overlay-bootstrap.js'
  ];
  function loadNext(){var script;if(index>=paths.length)return;script=document.createElement('script');script.async=false;script.src=paths[index++]+'?v='+version;script.onerror=function(){var target=document.getElementById('viewRoot');if(target){target.setAttribute('aria-busy','false');target.textContent='Der Bereich konnte nicht vollständig geladen werden. Bitte öffne ihn erneut.'}console.error('Michasecke: Modul konnte nicht geladen werden: '+script.src)};script.onload=loadNext;document.body.appendChild(script)}
  loadNext();
})();
