(function(){
  var version='1.1',index=0,paths=[
    'state/panel-state.js','state/guestbook-state.js','app/channel-theme.js',
    'components/dom.js','components/artwork.js','components/pagination.js','components/cat-animations.js','components/room-cat-placement.js',
    'templates/living-room-template.js','templates/polaroids-template.js','templates/today-template.js','templates/visitors-template.js',
    'templates/guestbook-template.js','templates/achievements-template.js','templates/admin-template.js',
    'api/transport.js','app/navigation.js','views/living-room.js','views/polaroids.js',
    'views/today.js','views/visitors.js','views/guestbook.js','views/achievements.js',
    'views/admin.js','interactions/living-room-interactions.js','interactions/polaroid-interactions.js',
    'interactions/guestbook-interactions.js',
    'interactions/today-interactions.js','interactions/admin-interactions.js',
    'components/achievement-toast.js','components/polaroid-toast.js','api/events.js','app/bootstrap.js'
  ];
  function loadNext(){
    var script;if(index>=paths.length)return;
    script=document.createElement('script');script.async=false;script.src=paths[index++]+'?v='+version;
    script.onerror=function(){var target=document.getElementById('viewRoot');if(target){target.setAttribute('aria-busy','false');target.textContent='Der Bereich konnte nicht vollständig geladen werden. Bitte öffne ihn erneut.'}console.error('Michasecke: Modul konnte nicht geladen werden: '+script.src)};script.onload=loadNext;document.body.appendChild(script);
  }
  loadNext();
})();
