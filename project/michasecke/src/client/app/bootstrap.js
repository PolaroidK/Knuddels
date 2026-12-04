(function(M){
  var order=['living','moments','today','visitors','guestbook','achievements','admin'],html='';
  for(var i=0;i<order.length;i++)html+=M.templates[order[i]]||'';
  M.byId('viewRoot').innerHTML=html;
  M.bindNavigation();M.bindLivingRoomInteractions();M.bindPolaroidInteractions();M.bindGuestbookInteractions();M.bindTodayInteractions();M.bindAdminInteractions();M.bindServerEvents();
  M.showView(M.currentView,false);M.initialize();if(window.MichaseckeStartup)window.MichaseckeStartup.complete();
})(window.MichaseckeClient);
