(function(window){
  function words(value){return Object.prototype.toString.call(value)==='[object Array]'?value.slice():[];}
  window.OnlyMenWordFilterState={create:function(initial){var current=words(initial);return{replace:function(next){current=words(next);},words:function(){return current.slice();}};}};
}(window));
