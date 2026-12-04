(function(){
  var button=document.querySelector('[data-close-overlay]');
  function close(){if(typeof Client!=='undefined'&&Client.close){Client.close();}}
  if(button){button.onclick=close;}
  document.addEventListener('keydown',function(event){if(event.key==='Escape'){close();}});
}());
