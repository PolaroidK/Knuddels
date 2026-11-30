(function(window,document){
  window.OnlyMenAdministrationWords={create:function(notice){
    var state=window.OnlyMenWordFilterState.create([]),query='',input=document.getElementById('wordInput'),button=document.getElementById('addWord');
    function render(){var all=state.words(),filtered=all.filter(function(word){return word.indexOf(query)!==-1;});window.OnlyMenWordFilterRenderer.render(document,{words:function(){return filtered;}},function(word){notice('Wort wird freigegeben …');window.OnlyMenAdministrationRequests.send('removeBlockedWord',{word:word});});document.getElementById('wordCount').textContent=all.length+' von 200 Wörtern gesperrt · '+filtered.length+' angezeigt';document.getElementById('emptyWords').textContent=all.length?'Keine passenden Wörter gefunden.':'Noch keine Wörter gesperrt.';}
    function load(){window.OnlyMenAdministrationRequests.send('refreshBlockedWords',{});}
    document.getElementById('wordForm').onsubmit=function(event){event.preventDefault();button.disabled=true;button.setAttribute('data-request-pending','true');notice('Wort wird gesperrt …');window.OnlyMenAdministrationRequests.send('addBlockedWord',{word:input.value});};
    document.getElementById('wordSearch').oninput=function(){query=this.value.toLowerCase();render();};
    document.getElementById('refreshWords').onclick=load;
    Client.addEventListener('wordFilterUpdated',window.OnlyMenListTransfers.create('words',function(words,message){state.replace(words);button.disabled=false;button.removeAttribute('data-request-pending');if(message){notice(message);}if(message.indexOf('wurde gesperrt.')!==-1){input.value='';}render();}));
    return{load:load};
  }};
})(window,document);
