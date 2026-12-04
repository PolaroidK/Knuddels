(function(){
  var state=window.OnlyMenProfileState.create((Client.pageData||{}).profile),renderer=window.OnlyMenProfileRenderer.create(document);
  function profileData(){return state.profileData(renderer.editorData());}
  document.getElementById('profileForm').onsubmit=function(event){event.preventDefault();renderer.setSaving(true);Client.sendEvent('saveProfile',profileData());};
  document.getElementById('openPreferences').onclick=function(){renderer.setPreferencesOpening(true);Client.sendEvent('saveProfileAndOpenPreferences',profileData());};
  window.OnlyMenProfileDeletion.install(document,function(){renderer.setDeleting(true);Client.sendEvent('deleteProfile',{});});
  Client.addEventListener('profileSaved',function(event){if(event.data.saved===true){state.replace(event.data.profile);renderer.render(state.current());}renderer.setSaving(false);renderer.setPreferencesOpening(false);renderer.notice(event.data.message);});
  Client.addEventListener('profileDeleted',function(){if(Client.close){Client.close();}});
  renderer.render(state.current());
}());
