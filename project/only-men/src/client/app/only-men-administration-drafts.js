(function(window,document){
  var dirty={};
  function count(){return Object.keys(dirty).length;}
  function pending(){return window.OnlyMenAdministrationRequests&&window.OnlyMenAdministrationRequests.pending();}
  function status(){var total=count();document.getElementById('adminSaveHint').textContent=pending()?'Anfrage wartet auf Serverbestätigung …':total?total+' Bereich'+(total===1?'':'e')+' mit ungespeicherten Änderungen.':'Keine offenen Änderungen.';}
  window.OnlyMenAdministrationDrafts={
    set:function(key,changed){if(changed){dirty[key]=true;}else{delete dirty[key];}status();},
    status:status,
    any:function(){return count()>0||pending();}
  };
})(window,document);
