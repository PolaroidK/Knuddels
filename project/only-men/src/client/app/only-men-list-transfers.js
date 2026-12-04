(function(window){
  // Setzt Listen erst nach Eingang aller Pakete einer aktuellen Übertragung zusammen.
  function create(field,apply){
    var latest=null,parts=[],received=0;
    function newer(left,right){var a=left.split(':'),b=right.split(':');return Number(a[0])>Number(b[0])||(a[0]===b[0]&&Number(a[1])>Number(b[1]));}
    return function(event){
      var data=event.data||{},id=data.transferId,index=data.chunkIndex,total=data.chunkCount,result=[],i;
      if(typeof id!=='string'||!isFinite(index)||index%1!==0||index<0||total%1!==0||total<1||total>200||index>=total||Object.prototype.toString.call(data[field])!=='[object Array]'){return;}
      if(latest!==id){if(latest&&!newer(id,latest)){return;}latest=id;parts=[];received=0;}
      if(parts[index]===undefined){received++;}parts[index]=data[field];
      if(received!==total){return;}
      for(i=0;i<total;i++){if(parts[i]===undefined){return;}result=result.concat(parts[i]);}
      apply(result,data.message||'');
    };
  }
  window.OnlyMenListTransfers={create:create};
})(window);
