// Figurenbewegung, Schlag und eine gemeinsame Übergabe der beiden getauschten Karten.
(function () {
  function tile(field) { return document.querySelector('[data-field="'+field+'"]'); }
  function play(state,event,done) {
    var reduced=window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches,animations=[],ghosts=[];
    function ghost(source,target,rotate) {
      if (!source || !target) { return; } var box=source.getBoundingClientRect(),end=target.getBoundingClientRect(),copy=source.cloneNode(true);
      copy.removeAttribute('id'); copy.className+=' meister-flight'; copy.style.cssText='position:fixed;left:'+box.left+'px;top:'+box.top+'px;width:'+box.width+'px;height:'+box.height+'px;margin:0;z-index:200;pointer-events:none';
      copy.setAttribute('aria-hidden','true'); document.body.appendChild(copy); ghosts.push(copy);
      if (copy.animate) { animations.push(copy.animate([{transform:'translate(0,0) rotate(0deg)'},{transform:'translate('+(end.left-box.left)+'px,'+(end.top-box.top)+'px) rotate('+rotate+'deg)'}],{duration:260,easing:'ease-in-out',fill:'forwards'}).finished.catch(function () {})); }
    }
    if (event.type==='finish' || reduced) { done(); return; }
    if (event.from!==null) { var source=tile(event.from).querySelector('img'),victim=tile(event.to).querySelector('img'); ghost(source,tile(event.to),0); if (source) { source.style.visibility='hidden'; } if (victim && victim.animate) { animations.push(victim.animate([{opacity:1},{opacity:0,transform:'scale(.75)'}],{duration:240,fill:'forwards'}).finished.catch(function () {})); } }
    Promise.all(animations).then(function () {
      animations=[]; ghosts.forEach(function (g) { g.remove(); }); ghosts=[];
      var used=document.querySelector('[data-owner="'+event.seat+'"][data-card="'+event.card+'"]'),exchange=document.querySelector('#exchange-card .move-card');
      ghost(used,exchange,180); ghost(exchange,used,180);
      return Promise.all(animations);
    }).then(function () { ghosts.forEach(function (g) { g.remove(); }); done(); });
  }
  window.HogMeisterMotion={play:play};
}());
