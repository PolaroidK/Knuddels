(function(M){
  M.send=function(type,data){var payload=data||{};if(JSON.stringify(payload).length>9500){M.setStatus('actionStatus','Die Anfrage ist zu groß.',true);return false}Client.sendEvent(type,payload);return true};
  M.loadView=function(view){if(M.isOverlay&&M.setOverlayLoading)M.setOverlayLoading(view,true);return M.send('loadPanelView',{view:view})};
  M.openAdminPopup=function(){return M.send('openAdminPopup',{})};
  M.openOverlay=function(view){return M.send('openPanelOverlay',{view:view})};
  M.closeOverlay=function(){return M.send('closePanelOverlay',{})};
  M.closePopup=function(){if(Client.close)Client.close()};
  M.initialize=function(){M.send('loadPanelShell',{});return M.loadView(M.currentView)};
})(window.MichaseckeClient);
