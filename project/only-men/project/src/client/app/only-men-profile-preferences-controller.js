(function(){
  var state=window.OnlyMenProfilePreferencesState.create((Client.pageData||{}).profile),renderer=window.OnlyMenProfilePreferencesRenderer.create(document);
  function profileData(){return state.profileData(renderer.preferences());}
  document.getElementById('preferencesForm').onsubmit=function(event){event.preventDefault();renderer.setSaving(true);Client.sendEvent('saveProfile',profileData());};
  document.getElementById('openProfile').onclick=function(){renderer.setEditorOpening(true);Client.sendEvent('saveProfileAndOpenEditor',profileData());};
  Client.addEventListener('profileSaved',function(event){if(event.data.saved===true){state.replace(event.data.profile);renderer.render(state.current());}renderer.setSaving(false);renderer.setEditorOpening(false);renderer.notice(event.data.message);});
  renderer.installChoiceUpdates();renderer.render(state.current());
}());
