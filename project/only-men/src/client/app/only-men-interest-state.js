(function(window){
  function create(pageData){
    var target=(pageData||{}).target||{};
    return {
      target:function(){return target;},
      hasTarget:function(){return !!target.userId;}
    };
  }
  window.OnlyMenInterestState={create:create};
})(window);
