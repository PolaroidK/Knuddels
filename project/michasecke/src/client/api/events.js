(function(M){
  function listen(type,handler){Client.addEventListener(type,function(event){handler((event&&event.data)||{})})}
  M.bindServerEvents=function(){
    listen('panelShell',applyShell);
    listen('livingView',function(data){M.setSection('living',data);M.renderLivingRoom()});
    listen('polaroidView',function(data){M.setSection('moments',data);M.page.moments=data.page||0;M.renderPolaroids()});
    listen('todayView',function(data){M.setSection('today',data);M.renderToday()});
    listen('visitorsView',function(data){M.setSection('visitors',data);M.renderVisitors()});
    listen('guestbookView',function(data){var first=M.store.guestbook.guestbookTotal===undefined;M.applyGuestbookOverview(data,first)});
    listen('guestbookPage',M.applyGuestbookPage);
    listen('achievementsView',function(data){M.setSection('achievements',data);M.renderAchievements()});
    listen('adminView',function(data){M.setSection('admin',data);M.resetAdminForm();M.renderAdmin()});
    listen('overlayView',function(data){if(M.isOverlay)M.showView(data.view,true)});
    listen('autoUpdateStatus',function(data){M.store.admin.autoUpdate=data.status||{};M.renderAdmin()});
    listen('actionApplied',function(data){applyFeedback(data.feedback||{});M.initialize()});
    listen('panelRefreshRequested',function(){M.initialize()});
    bindErrors();
  };
  function applyShell(data){M.setSection('shell',data.shell||{});renderShell();applyFeedback(data)}
  function applyFeedback(data){
    if(data.showGuestbookEntries)M.showGuestbookEntries();
    if(data.message)M.setStatus(data.statusTarget||statusTarget(),data.message,false);
    if(data.unlocked&&data.unlocked.length)M.showAchievementToast(data.unlocked);
    if(data.moments&&data.moments.length)M.showPolaroidToast(data.moments);
    if(data.clearGuestbookForm)M.byId('guestbookText').value='';
  }
  function renderShell(){var s=M.store.shell;M.byId('adminNav').hidden=!s.isAdmin;if(M.isPopup)M.renderAdmin();M.showView(M.currentView,false)}
  function statusTarget(){return M.currentView==='guestbook'?'guestbookStatus':M.currentView==='admin'?'adminStatus':M.currentView==='today'?'moodStatus':'actionStatus'}
  function bindErrors(){listen('actionError',function(d){M.setStatus('actionStatus',d.message||'Aktion fehlgeschlagen.',true)});listen('polaroidError',function(d){M.setStatus('polaroidStatus',d.message||'Momente konnten nicht geladen werden.',true)});listen('todayError',function(d){M.setStatus('moodStatus',d.message||'Stimmung konnte nicht gespeichert werden.',true)});listen('taskError',function(d){M.setStatus('taskStatus',d.message||'Tagesaufgabe konnte nicht gespeichert werden.',true)});listen('guestbookError',function(d){M.setStatus('guestbookStatus',d.message||'Eintrag fehlgeschlagen.',true)});listen('adminError',function(d){M.setStatus(M.currentView==='admin'&&M.page.admin===3?'updateStatus':'adminStatus',d.message||'Speichern fehlgeschlagen.',true)})}
})(window.MichaseckeClient);
