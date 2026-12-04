(function(window){
  function create(initialProfile){
    var profile=initialProfile||{};
    function preferences(){
      return {
        relationshipStatus:profile.relationshipStatus||'Keine Angabe',style:profile.style||'Flirt & Knistern',
        ageMin:profile.ageMin||18,ageMax:profile.ageMax||99,tags:profile.tags||[],customTags:(profile.customTags||[]).join(', ')
      };
    }
    return {
      current:function(){return profile;},
      replace:function(next){profile=next||profile;},
      profileData:function(editor){
        var saved=preferences();
        return {
          alias:editor.alias,about:editor.about,vibe:editor.vibe,status:editor.status,showPhoto:editor.showPhoto,
          allowMoments:editor.allowMoments,relationshipStatus:saved.relationshipStatus,style:saved.style,
          ageMin:saved.ageMin,ageMax:saved.ageMax,tags:saved.tags,customTags:saved.customTags
        };
      }
    };
  }
  window.OnlyMenProfileState={create:create};
})(window);
