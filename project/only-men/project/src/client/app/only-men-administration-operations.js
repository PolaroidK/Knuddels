(function(window,document){
  window.OnlyMenAdministrationOperations={create:function(notice){
    var button=document.getElementById('requestAppUpdate');
    function load(){window.OnlyMenAdministrationRequests.send('refreshAdministrationStatus',{});}
    Client.addEventListener('administrationStatus',function(event){var data=event.data;document.getElementById('operationOnline').textContent=data.online;document.getElementById('operationProfiles').textContent=data.profiles;document.getElementById('operationReports').textContent=data.reports;document.getElementById('operationWords').textContent=data.words;});
    Client.addEventListener('administrationUpdateResult',function(event){button.disabled=false;button.removeAttribute('data-request-pending');notice(event.data.message);});
    button.onclick=function(){window.OnlyMenAdministrationConfirmation.open('App auf Änderungen prüfen und aktualisieren?','Bei bereitgestellten Änderungen wird ein Neustart angefordert. Bitte speichere offene Entwürfe vorher. Ohne Änderungen erfolgt kein Neustart.',function(){button.disabled=true;button.setAttribute('data-request-pending','true');notice('Dateistand wird geprüft …');window.OnlyMenAdministrationRequests.send('requestAdministrationUpdate',{});});};
    document.getElementById('refreshOperations').onclick=load;return{load:load};
  }};
})(window,document);
