(function(window){
  function create(document){
    function byId(id){return document.getElementById(id);}
    function selectedTags(){
      var checked=document.querySelectorAll('#tagChoices input:checked'),result=[],i;
      for(i=0;i<checked.length;i++){result.push(checked[i].value);}
      return result;
    }
    function updateChoices(){
      var selected=selectedTags(),inputs=document.querySelectorAll('#tagChoices input'),i;
      for(i=0;i<inputs.length;i++){
        inputs[i].disabled=!inputs[i].checked&&selected.length>=3;
        inputs[i].parentNode.classList.toggle('selected',inputs[i].checked);
      }
    }
    return {
      render:function(profile){
        var inputs=document.querySelectorAll('#tagChoices input'),i;
        byId('relationshipStatus').value=profile.relationshipStatus||'Keine Angabe';
        byId('style').value=profile.style||'Flirt & Knistern';
        byId('ageMin').value=profile.ageMin||18;byId('ageMax').value=profile.ageMax||99;
        byId('customTags').value=(profile.customTags||[]).join(', ');
        for(i=0;i<inputs.length;i++){inputs[i].checked=(profile.tags||[]).indexOf(inputs[i].value)>=0;}
        updateChoices();
      },
      preferences:function(){return {relationshipStatus:byId('relationshipStatus').value,style:byId('style').value,ageMin:byId('ageMin').value,ageMax:byId('ageMax').value,tags:selectedTags(),customTags:byId('customTags').value};},
      installChoiceUpdates:function(){var choices=document.querySelectorAll('#tagChoices input'),i;for(i=0;i<choices.length;i++){choices[i].onchange=updateChoices;}},
      setSaving:function(saving){byId('save').disabled=saving;},
      setEditorOpening:function(opening){byId('openProfile').disabled=opening;},
      notice:function(message){byId('notice').textContent=message||'';}
    };
  }
  window.OnlyMenProfilePreferencesRenderer={create:create};
})(window);
