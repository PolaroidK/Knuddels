(function(window){
  function create(document){
    function byId(id){return document.getElementById(id);}
    return {
      render:function(profile){
        byId('nickname').value=profile.nickname||profile.displayName||'';
        byId('alias').value=profile.alias||'';
        byId('about').value=profile.about||'';
        byId('vibe').value=profile.vibe||'Egal';
        byId('status').value=profile.status||'Nur schauen';
        byId('showPhoto').checked=profile.showPhoto===true;
        byId('allowMoments').checked=profile.allowMoments===false;
      },
      editorData:function(){
        return {
          alias:byId('alias').value,about:byId('about').value,vibe:byId('vibe').value,status:byId('status').value,
          showPhoto:byId('showPhoto').checked,allowMoments:!byId('allowMoments').checked
        };
      },
      setSaving:function(saving){byId('save').disabled=saving;},
      setPreferencesOpening:function(opening){byId('openPreferences').disabled=opening;},
      setDeleting:function(deleting){byId('deleteProfile').disabled=deleting;},
      notice:function(message){byId('notice').textContent=message||'';}
    };
  }
  window.OnlyMenProfileRenderer={create:create};
})(window);
