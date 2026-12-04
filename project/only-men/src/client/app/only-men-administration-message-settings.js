(function(window,document){
  window.OnlyMenAdministrationMessageSettings={create:function(prefix,eventName,notice){
    var form=document.getElementById(prefix+'SettingsForm'),enabled=document.getElementById(prefix+'Enabled'),interval=document.getElementById(prefix+'Interval'),hint=document.getElementById(prefix+'Schedule'),button=form.querySelector('button[type="submit"]'),dirty=false;
    var picker=document.createElement('select');picker.id=interval.id;[15,30,60,90,120,180].forEach(function(minutes){var option=document.createElement('option');option.value=minutes;option.textContent='Alle '+minutes+' Minuten';picker.appendChild(option);});interval.replaceWith(picker);interval=picker;
    form.oninput=function(){dirty=true;window.OnlyMenAdministrationDrafts.set(prefix+'Settings',true);};
    form.onsubmit=function(event){event.preventDefault();button.disabled=true;button.setAttribute('data-request-pending','true');window.OnlyMenAdministrationRequests.send(eventName,{enabled:enabled.checked,intervalMinutes:Number(interval.value)});};
    return{apply:function(data){
      if(data.saved&&window.OnlyMenAdministrationRequests.matches(data)){dirty=false;window.OnlyMenAdministrationDrafts.set(prefix+'Settings',false);}
      if(!dirty){enabled.checked=data.enabled;if(!Array.prototype.some.call(interval.options,function(option){return Number(option.value)===data.intervalMinutes;})){var legacy=document.createElement('option');legacy.value=data.intervalMinutes;legacy.textContent='Alle '+data.intervalMinutes+' Minuten (bisheriger Wert)';interval.appendChild(legacy);}interval.value=data.intervalMinutes;}
      hint.textContent=(data.enabled?(data.nextAt?'Nächste Ausgabe frühestens: '+new Date(data.nextAt).toLocaleString('de-DE')+' · alle '+data.intervalMinutes+' Minuten':'Aktiviert. Es fehlen aktive gespeicherte Texte zum Versenden.'):'Automatischer Versand ist pausiert.')+(data.lastSentAt?' · Zuletzt gesendet: '+new Date(data.lastSentAt).toLocaleString('de-DE'):'')+(data.lastOutcome?' · '+data.lastOutcome:'')+(data.lastError?' · '+data.lastError:'');
      if(data.message){notice(data.message);}
    },dirty:function(){return dirty;}};
  }};
})(window,document);
