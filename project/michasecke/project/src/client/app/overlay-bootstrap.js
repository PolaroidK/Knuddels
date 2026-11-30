(function(M){
  var order=['moments','today','visitors','guestbook','achievements'],html='';
  for(var i=0;i<order.length;i++)html+=M.templates[order[i]]||'';
  M.byId('viewRoot').innerHTML=html;
  M.bindOverlayNavigation();M.bindPolaroidInteractions();M.bindGuestbookInteractions();M.bindTodayInteractions();M.bindOverlayEvents();
  M.showOverlayView(M.currentView,false);
  M.initialize();M.byId('viewRoot').setAttribute('aria-busy','false');
})(window.MichaseckeClient);
