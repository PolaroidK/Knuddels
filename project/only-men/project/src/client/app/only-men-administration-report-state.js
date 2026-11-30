(function(window){
  window.OnlyMenAdministrationReportState={create:function(){
    var rows=[],meta={page:1,pages:1,total:0,open:0,matching:0},status='Neu',query='';
    return {rows:function(){return rows.slice();},replace:function(value){rows=value;},meta:function(){return meta;},setMeta:function(value){meta=value;},
      criteria:function(){return{page:meta.page,status:status,query:query};},
      filter:function(value){status=value;meta.page=1;},search:function(value){query=value;meta.page=1;},page:function(value){meta.page=Math.max(1,Math.min(meta.pages,value));}};
  }};
})(window);
