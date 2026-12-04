(function(window){
  // Besitzt nur den Bestätigungszustand der freiwilligen Profillöschung.
  function install(document,onConfirm){
    var opener=document.getElementById('deleteProfile'),panel=document.getElementById('deleteConfirmation');
    var confirm=document.getElementById('confirmDeleteProfile'),cancel=document.getElementById('cancelDeleteProfile'),pending=false;
    function close(){if(pending){return;}panel.hidden=true;opener.hidden=false;opener.focus();}
    opener.onclick=function(){panel.hidden=false;opener.hidden=true;confirm.focus();if(panel.scrollIntoView){panel.scrollIntoView({block:'nearest'});}};
    cancel.onclick=close;
    confirm.onclick=function(){if(pending){return;}pending=true;confirm.disabled=true;cancel.disabled=true;onConfirm();};
    document.addEventListener('keydown',function(event){if(event.key==='Escape'&&!panel.hidden){event.stopImmediatePropagation();event.preventDefault();close();}});
  }
  window.OnlyMenProfileDeletion={install:install};
})(window);
