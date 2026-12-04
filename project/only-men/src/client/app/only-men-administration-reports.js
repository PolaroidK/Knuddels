(function(window,document){
  window.OnlyMenAdministrationReports={create:function(notice){
    var state=window.OnlyMenAdministrationReportState.create(),filters=document.querySelectorAll('[data-report-filter]'),searchTimer=null,i;
    function render(){window.OnlyMenAdministrationReportRenderer.render(document,state,function(id){notice('Meldung wird abgeschlossen …');window.OnlyMenAdministrationRequests.send('completeAdministrationReport',{id:id});});}
    function load(){window.OnlyMenAdministrationRequests.send('refreshAdministrationReports',state.criteria());}
    Client.addEventListener('administrationReportsMeta',function(event){state.setMeta(event.data);});
    Client.addEventListener('administrationReportsUpdated',window.OnlyMenListTransfers.create('reports',function(rows){state.replace(rows);render();}));
    Client.addEventListener('administrationReportHandled',function(event){notice(event.data.message,!event.data.success);load();});
    for(i=0;i<filters.length;i++){filters[i].onclick=function(){var j;state.filter(this.getAttribute('data-report-filter'));for(j=0;j<filters.length;j++){filters[j].setAttribute('aria-pressed',filters[j]===this?'true':'false');}load();};}
    document.getElementById('reportSearch').oninput=function(){var value=this.value;if(searchTimer){window.clearTimeout(searchTimer);}searchTimer=window.setTimeout(function(){state.search(value);load();},250);};
    document.getElementById('previousReports').onclick=function(){state.page(state.meta().page-1);load();};
    document.getElementById('nextReports').onclick=function(){state.page(state.meta().page+1);load();};
    document.getElementById('refreshReports').onclick=load;
    return{load:load};
  }};
})(window,document);
