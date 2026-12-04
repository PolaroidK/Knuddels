(function(window){
  function create(initialProfile){
    var profile=initialProfile||{};
    return {
      current:function(){return profile;},
      replace:function(next){profile=next||profile;},
      profileData:function(preferences){
        return {
          alias:profile.alias||'',about:profile.about||'',vibe:profile.vibe||'Egal',status:profile.status||'Nur schauen',
          showPhoto:profile.showPhoto===true,allowMoments:profile.allowMoments!==false,
          relationshipStatus:preferences.relationshipStatus,style:preferences.style,ageMin:preferences.ageMin,ageMax:preferences.ageMax,
          tags:preferences.tags,customTags:preferences.customTags
        };
      }
    };
  }
  window.OnlyMenProfilePreferencesState={create:create};
})(window);
