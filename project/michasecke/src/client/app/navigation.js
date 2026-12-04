(function(M){
  function isPanel(view){return view!=='living'}
  function setActiveNavigation(view){document.querySelectorAll('[data-view]').forEach(function(el){var active=el.getAttribute('data-view')===view;el.classList.toggle('active',active);if(active)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current')})}
  M.closeContentPanel=function(){
    if(M.isPopup){M.closePopup();return}
    if(M.isOverlay){M.closeOverlay();return}
    if(M.currentView!=='living')M.showView('living',false);
  };
  M.showView=function(view,load){
    if(M.isPopup)view='admin';
    if(view==='admin'&&!M.isPopup&&!M.store.shell.isAdmin){M.byId('adminNav').hidden=true;return false}
    if(M.isOverlay&&view==='living'){M.closeOverlay();return}
    if(M.isPopup&&view==='living'){M.closePopup();return}
    if(!M.isOverlay&&!M.isPopup&&view==='admin'){setActiveNavigation(view);M.openAdminPopup();return}
    if(!M.isOverlay&&!M.isPopup&&isPanel(view)){setActiveNavigation(view);M.openOverlay(view);return}
    if(load!==false&&isPanel(view)&&M.currentView===view){M.closeContentPanel();return}
    M.currentView=view;
    document.querySelectorAll('.view').forEach(function(el){el.classList.toggle('active',el.id==='view-'+view)});
    setActiveNavigation(view);
    if(load!==false&&isPanel(view))M.loadView(view);
  };
  M.bindNavigation=function(){
    document.querySelectorAll('[data-view]').forEach(function(button){button.onclick=function(){M.showView(button.getAttribute('data-view'),true)}});
    document.querySelectorAll('.viewHead').forEach(function(head){var close=M.make('button','panelClose','×');close.type='button';close.setAttribute('aria-label','Panel schließen');close.onclick=M.closeContentPanel;head.appendChild(close)});
    document.addEventListener('keydown',function(event){if(event.key==='Escape')M.closeContentPanel()});
    M.byId('roomScene').onclick=function(event){if(event.target===this&&M.currentView!=='living')M.closeContentPanel()};
  };
})(window.MichaseckeClient);
