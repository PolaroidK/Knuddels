(function(window){
  function send(button,event){
    button.disabled=true;
    Client.sendEvent(event,{});
    window.setTimeout(function(){button.disabled=false},1500);
  }
  window.OnlyMenHeaderActions={
    install:function(root){
      var buttons=root.querySelectorAll('[data-onlymen-event]'),i;
      for(i=0;i<buttons.length;i++){
        (function(button){button.onclick=function(){send(button,button.getAttribute('data-onlymen-event'))}})(buttons[i]);
      }
    }
  };
})(window);
