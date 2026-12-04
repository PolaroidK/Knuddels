(function(window){
  var bootstrap=Client.pageData||{},isPopup=bootstrap.presentation==='popup';
  var M=window.MichaseckeClient={
    store:{bootstrap:bootstrap,shell:{},living:{},moments:{},today:{},visitors:{},guestbook:{},achievements:{},admin:{}},
    currentView:isPopup?'admin':bootstrap.initialView||'living',
    isOverlay:bootstrap.presentation==='overlay',
    isPopup:isPopup,
    page:{today:0,visitors:0,guestbook:0,moments:0,achievements:0,admin:0},
    templates:{},views:{}
  };
  if(M.isOverlay)document.documentElement.className+=' overlayMode';
  if(M.isPopup){
    document.documentElement.className+=' popupMode';
    document.querySelector('nav').style.display='none';
    document.getElementById('viewRoot').style.inset='0';
  }
  M.setSection=function(name,value){M.store[name]=value||{}};
})(window);
