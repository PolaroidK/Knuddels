(function(root){
  var delay=12000,timer,finished=false;
  function stop(){if(timer){clearTimeout(timer);timer=null}root.removeEventListener('error',fail,true)}
  function retry(){root.location.reload()}
  function fail(){
    var target,button;if(finished)return;stop();target=document.getElementById('viewRoot');if(!target)return;
    target.setAttribute('aria-busy','false');target.innerHTML='<section class="startupStatus startupStatusError" role="alert"><span class="startupSpinner" aria-hidden="true"></span><h2>Laden fehlgeschlagen</h2><p>Michasecke konnte nicht vollständig geladen werden.</p><button class="button primary" id="startupRetry" type="button">Erneut versuchen</button></section>';
    button=document.getElementById('startupRetry');if(button)button.addEventListener('click',retry);
  }
  function complete(){var target;if(finished)return;finished=true;stop();target=document.getElementById('viewRoot');if(target)target.setAttribute('aria-busy','false')}
  root.addEventListener('error',fail,true);timer=setTimeout(fail,delay);root.MichaseckeStartup={complete:complete,fail:fail};
})(window);
