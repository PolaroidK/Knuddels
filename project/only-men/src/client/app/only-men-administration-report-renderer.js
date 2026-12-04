(function(window){
  function date(value){return value?new Date(value).toLocaleString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}):'';}
  function node(document,tag,className,text){var item=document.createElement(tag);if(className){item.className=className;}if(text!==undefined){item.textContent=text;}return item;}
  function card(document,report,complete){
    var item=node(document,'article','report-card'),head=node(document,'header'),title=node(document,'div'),status=node(document,'span','report-status',report.status),body=node(document,'div','report-body'),footer=node(document,'footer'),button;
    title.appendChild(node(document,'div','report-subject',report.subject));title.appendChild(node(document,'div','report-meta',report.id+' · '+date(report.createdAt)));head.appendChild(title);status.setAttribute('data-open',report.status==='Neu'?'true':'false');head.appendChild(status);item.appendChild(head);body.appendChild(node(document,'p','',report.reason));item.appendChild(body);
    if(report.status==='Erledigt'){footer.appendChild(node(document,'span','report-handled','Erledigt am '+date(report.handledAt)+(report.handledBy?' von '+report.handledBy:'')));}
    else{footer.appendChild(node(document,'span','report-handled','Vertraulich · Nur Verwaltung'));button=node(document,'button','','Als erledigt markieren');button.type='button';button.onclick=function(){button.disabled=true;button.setAttribute('data-request-pending','true');complete(report.id);};footer.appendChild(button);}
    item.appendChild(footer);return item;
  }
  window.OnlyMenAdministrationReportRenderer={render:function(document,state,complete){
    var list=document.getElementById('adminReports'),rows=state.rows(),meta=state.meta(),i;
    list.textContent='';for(i=0;i<rows.length;i++){list.appendChild(card(document,rows[i],complete));}
    document.getElementById('emptyReports').hidden=rows.length>0;
    document.getElementById('reportSummary').textContent=meta.open+' offen · '+meta.total+' Meldungen insgesamt · '+meta.matching+' passend';
    document.getElementById('reportBadge').textContent=meta.open;
    document.getElementById('reportPage').textContent='Seite '+meta.page+' von '+meta.pages;
    document.getElementById('previousReports').disabled=meta.page<=1;document.getElementById('nextReports').disabled=meta.page>=meta.pages;
  }};
})(window);
