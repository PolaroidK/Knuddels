(function(M){
  var loadedViews={polaroidView:'moments',todayView:'today',visitorsView:'visitors',guestbookView:'guestbook',guestbookPage:'guestbook',achievementsView:'achievements'};
  function listen(type,handler){Client.addEventListener(type,function(event){
    var view=loadedViews[type];
    if(view){clearError();if(M.setOverlayLoading)M.setOverlayLoading(view,false)}
    if(/Error$/.test(type)&&M.setOverlayLoading)M.setOverlayLoading(M.currentView,false);
    handler((event&&event.data)||{});
  })}
  function renderCurrent(){var renderers={moments:'renderPolaroids',today:'renderToday',visitors:'renderVisitors',guestbook:'renderGuestbook',achievements:'renderAchievements'},name=renderers[M.currentView];if(name&&M[name])M[name]()}
  function clearError(){var notice=document.querySelector('.view.active .overlayError');if(notice)notice.textContent=''}
  function applyFeedback(data){
    if(data.showGuestbookEntries){M.showGuestbookEntries();if(M.focusOverlayContent)M.focusOverlayContent()}
    if(data.clearGuestbookForm)M.byId('guestbookText').value='';
    if(data.message)M.setStatus(data.statusTarget||(M.currentView==='guestbook'?'guestbookStatus':'moodStatus'),data.message,false);
    if(data.message&&M.currentView==='guestbook')M.setStatus('guestbookFeedback',data.message,false);
  }
  function showError(message){
    var stage=document.querySelector('.view.active .stage');if(!stage)return;
    var notice=stage.querySelector('.overlayError');
    if(!notice){notice=M.make('div','status error overlayError');notice.setAttribute('role','status');stage.insertBefore(notice,stage.firstChild)}
    notice.textContent=message;
  }
  function errors(){listen('actionError',function(data){showError(data.message||'Aktion fehlgeschlagen.')});listen('polaroidError',function(data){M.setStatus('polaroidStatus',data.message||'Momente konnten nicht geladen werden.',true)});listen('todayError',function(data){M.setStatus('moodStatus',data.message||'Stimmung konnte nicht gespeichert werden.',true)});listen('taskError',function(data){M.setStatus('taskStatus',data.message||'Tagesaufgabe konnte nicht gespeichert werden.',true)});listen('guestbookError',function(data){showError(data.message||'Eintrag fehlgeschlagen.')})}
  M.bindOverlayEvents=function(){
    listen('panelShell',function(data){M.setSection('shell',data.shell||{});applyFeedback(data);renderCurrent()});
    listen('polaroidView',function(data){M.setSection('moments',data);M.page.moments=data.page||0;M.renderPolaroids();M.setStatus('polaroidStatus','',false)});
    listen('todayView',function(data){M.setSection('today',data);M.renderToday()});
    listen('visitorsView',function(data){M.setSection('visitors',data);M.renderVisitors()});
    listen('guestbookView',function(data){var first=M.store.guestbook.guestbookTotal===undefined;M.applyGuestbookOverview(data,first)});
    listen('guestbookPage',M.applyGuestbookPage);
    listen('achievementsView',function(data){M.setSection('achievements',data);M.renderAchievements()});
    listen('overlayView',function(data){if(M.isOverlay)M.showOverlayView(data.view,true)});
    listen('actionApplied',function(data){applyFeedback(data.feedback||{});M.initialize()});
    listen('panelRefreshRequested',function(){M.initialize()});
    errors();
  };
})(window.MichaseckeClient);
