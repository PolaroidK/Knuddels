(function(global){
  var namespace=global.OnlyMenDiscover=global.OnlyMenDiscover||{};
  function avatar(document,node,url,name){
    var image;
    node.innerHTML='';
    if(url){image=document.createElement('img');image.src=url;image.alt='';node.appendChild(image);}
    else{node.textContent=(name||'?').charAt(0).toUpperCase();}
  }
  function tags(document,node,list){
    var i,tag;
    node.innerHTML='';
    for(i=0;i<(list||[]).length;i++){tag=document.createElement('span');tag.className='tag';tag.textContent=list[i];node.appendChild(tag);}
  }
  function emptyCard(document,onOpenProfile){
    var card=document.createElement('section'),heading=document.createElement('strong'),copy=document.createElement('p'),button=document.createElement('button');
    card.className='empty';heading.textContent='Noch keine Kontaktanzeigen online';copy.textContent='Schau später noch einmal vorbei oder erstelle deine eigene Anzeige.';
    button.type='button';button.textContent='Mein Profil öffnen';button.onclick=onOpenProfile;
    card.appendChild(heading);card.appendChild(copy);card.appendChild(button);
    return card;
  }
  function profileCard(document,entry,onOpenInterest){
    var card=document.createElement('article'),picture=document.createElement('div'),copy=document.createElement('div'),name=document.createElement('strong'),style=document.createElement('span'),meta=document.createElement('span'),about=document.createElement('p'),status=document.createElement('span'),tagBox=document.createElement('div'),button=document.createElement('button');
    card.className='card';picture.className='avatar';avatar(document,picture,entry.photoUrl,entry.displayName);
    copy.className='copy';name.textContent=entry.displayName;style.textContent=entry.style||'Flirt & Knistern';meta.className='meta';meta.textContent=(entry.vibe||'Egal')+' · '+(entry.relationshipStatus||'Keine Angabe')+' · '+(entry.ageMin||18)+'–'+(entry.ageMax||99);about.className='about';about.textContent=entry.about||'';status.className='status';status.textContent=entry.status||'Lust auf Nachrichten';tagBox.className='tags';tags(document,tagBox,entry.tags);
    button.type='button';button.textContent='Interesse zeigen';button.onclick=function(){onOpenInterest(entry.userId);};
    copy.appendChild(name);copy.appendChild(style);copy.appendChild(meta);if(about.textContent){copy.appendChild(about)}card.appendChild(picture);card.appendChild(copy);card.appendChild(status);card.appendChild(tagBox);card.appendChild(button);
    return card;
  }
  namespace.createRenderer=function(document,actions){
    return {
      render:function(container,entries){
        var i;
        container.innerHTML='';
        if(!entries.length){container.appendChild(emptyCard(document,actions.openProfile));return;}
        for(i=0;i<entries.length;i++){container.appendChild(profileCard(document,entries[i],actions.openInterest));}
      }
    };
  };
}(window));
