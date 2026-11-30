(function(M){
  var views={moments:true,today:true,visitors:true,guestbook:true,achievements:true};
  M.closeContentPanel=function(){M.closeOverlay()};
  M.focusOverlayContent=function(){
    var stage=document.querySelector('.view.active .stage');
    if(stage){stage.scrollTop=0;stage.focus()}
  };
  M.setOverlayLoading=function(view,loading){
    var section=M.byId('view-'+view),stage=section&&section.querySelector('.stage'),notice;
    if(!stage)return;
    stage.setAttribute('aria-busy',loading?'true':'false');
    notice=stage.querySelector('.overlayLoadStatus');
    if(!notice){notice=M.make('div','overlayLoadStatus','Wird geladen …');notice.setAttribute('role','status');stage.insertBefore(notice,stage.firstChild)}
    notice.hidden=!loading;
  };
  M.showOverlayView=function(view,load){
    if(!views[view])return false;
    M.currentView=view;
    document.querySelectorAll('.view').forEach(function(el){el.classList.toggle('active',el.id==='view-'+view)});
    var active=document.querySelector('.view.active');
    if(active){active.tabIndex=-1;active.focus();if(load){var stage=active.querySelector('.stage');if(stage)stage.scrollTop=0}}
    if(load)M.loadView(view);
    return true;
  };
  M.bindOverlayNavigation=function(){
    document.querySelectorAll('.viewHead').forEach(function(head){
      var close=M.make('button','panelClose','×'),view=head.parentElement,stage=view.querySelector('.stage'),title=head.querySelector('h2');
      close.type='button';close.setAttribute('aria-label','Bereich schließen');close.onclick=M.closeOverlay;head.appendChild(close);
      if(title){title.id=view.id+'-title';view.setAttribute('aria-labelledby',title.id);if(stage)stage.setAttribute('aria-label',title.textContent+' – Inhalt')}
      if(stage){stage.tabIndex=0;stage.setAttribute('role','region')}
    });
    document.addEventListener('keydown',function(event){if(event.key==='Escape')M.closeOverlay()});
  };
})(window.MichaseckeClient);
