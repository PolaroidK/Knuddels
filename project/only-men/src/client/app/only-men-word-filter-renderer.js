(function(window){
  function item(document,word,onRemove){var entry=document.createElement('li'),label=document.createElement('span'),button=document.createElement('button');label.textContent=word;button.type='button';button.textContent='Erlauben';button.onclick=function(){onRemove(word);};entry.appendChild(label);entry.appendChild(button);return entry;}
  window.OnlyMenWordFilterRenderer={render:function(document,state,onRemove){var list=document.getElementById('words'),empty=document.getElementById('emptyWords'),words=state.words(),i;list.innerHTML='';empty.hidden=words.length>0;for(i=0;i<words.length;i++){list.appendChild(item(document,words[i],onRemove));}}};
}(window));
