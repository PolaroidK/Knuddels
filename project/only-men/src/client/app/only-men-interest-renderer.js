(function(window){
  function create(document){
    function byId(id){return document.getElementById(id);}
    function text(id,value){byId(id).textContent=value||'';}
    function renderTags(target){
      var box=byId('tags'),list=target.tags||[],i,tag;
      box.innerHTML='';
      for(i=0;i<list.length;i++){tag=document.createElement('span');tag.className='tag';tag.textContent=list[i];box.appendChild(tag);}
    }
    return {
      render:function(target,hasTarget){
        var avatar=byId('avatar'),image;
        byId('sendInterest').disabled=!hasTarget;
        byId('openDiscover').hidden=hasTarget;
        avatar.innerHTML='';
        if(!hasTarget){avatar.textContent='♥';text('name','Noch keine Anzeige ausgewählt');text('style','Wähle in Entdecken zuerst ein Profil aus.');renderTags({});return;}
        if(target.photoUrl){image=document.createElement('img');image.src=target.photoUrl;image.alt='';avatar.appendChild(image);}
        else{avatar.textContent=(target.displayName||'?').charAt(0).toUpperCase();}
        text('name',target.displayName);text('style',target.style||'Flirt & Knistern');renderTags(target);
      },
      setSending:function(sending){byId('sendInterest').disabled=sending;},
      notice:function(message){text('notice',message);}
    };
  }
  window.OnlyMenInterestRenderer={create:create};
})(window);
