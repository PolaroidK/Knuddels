(function(M){
  var activeCat,activeMood,activePhase,generation=0,timers=[],preloads={};
  var manifest={
    sleepy:{blink:null,ears:{asset:'assets/cat/ear-sleep/ears-twitch.png'},tail:{left:'assets/cat/tail-sleep/tail-left.png',right:'assets/cat/tail-sleep/tail-right.png'}},
    curious:{blink:{asset:'assets/cat/blink-coffee/eyes-closed.png'},ears:{asset:'assets/cat/ear-coffee/ears-twitch.png'},tail:{left:'assets/cat/tail-coffee/tail-left.png',right:'assets/cat/tail-coffee/tail-right.png'},yawn:{asset:'assets/cat/yawn-coffee/mouth-open.png'}},
    delighted:{blink:{asset:'assets/cat/blink-window/eyes-closed.png'},ears:{asset:'assets/cat/ear-window/ears-twitch.png'},tail:null},
    mischievous:{blink:{asset:'assets/cat/blink-play/eyes-closed.png'},ears:{asset:'assets/cat/ear-play/ears-twitch.png'},tail:{left:'assets/cat/tail-play/tail-left.png',right:'assets/cat/tail-play/tail-right.png'}}
  };
  M.catAnimations={manifest:manifest,update:update,debug:function(){return{generation:generation,timerCount:timers.length,mood:activeMood,phase:activePhase}}};
  function update(mood,phase,cat){if(cat===activeCat&&mood===activeMood&&phase===activePhase)return;stop();activeCat=cat;activeMood=mood;activePhase=phase;clearLayers();preloadMood(mood);if(!reduced())scheduleAll()}
  function stop(){generation++;timers.forEach(window.clearTimeout);timers=[]}
  function clearLayers(){if(!activeCat)return;activeCat.classList.remove('is-blinking','is-ear-twitching','is-tail-twitching','is-yawning');['--blink-asset','--ear-asset','--tail-asset','--yawn-asset'].forEach(function(name){activeCat.style.removeProperty(name)})}
  function scheduleAll(){wait(blink,3000,7000);wait(ears,8000,20000);wait(tail,5000,12000);wait(yawn,45000,120000)}
  function wait(action,min,max){if(!supports(action.name))return;later(action,min+Math.round(Math.random()*(max-min)))}
  function later(action,delay){var run=generation,id=window.setTimeout(function(){remove(id);if(run===generation)action()},delay);timers.push(id)}
  function remove(id){timers=timers.filter(function(timer){return timer!==id})}
  function blink(){var item=entry('blink');if(!usable(item)){wait(blink,800,1800);return}show({property:'--blink-asset',className:'is-blinking',asset:item.asset,duration:150,next:function(){wait(blink,3000,7000)}})}
  function ears(){var item=entry('ears');if(!usable(item)){wait(ears,1000,2500);return}show({property:'--ear-asset',className:'is-ear-twitching',asset:item.asset,duration:140,next:function(){wait(ears,8000,20000)}})}
  function tail(){var item=entry('tail');if(!usable(item)){wait(tail,1000,2500);return}show({property:'--tail-asset',className:'is-tail-twitching',asset:item.left,duration:150,next:function(){show({property:'--tail-asset',className:'is-tail-twitching',asset:item.right,duration:150,next:function(){wait(tail,5000,12000)}})}})}
  function yawn(){var item=entry('yawn');if(!usable(item)){wait(yawn,3000,7000);return}show({property:'--yawn-asset',className:'is-yawning',asset:item.asset,duration:620,next:function(){wait(yawn,45000,120000)}})}
  function show(options){var cat=activeCat,run=generation;if(!cat)return;cat.style.setProperty(options.property,'url("'+options.asset+'")');cat.classList.add(options.className);later(function(){if(cat!==activeCat)return;cat.classList.remove(options.className);options.next()},options.duration);if(run!==generation)cat.classList.remove(options.className)}
  function entry(name){return manifest[activeMood]&&manifest[activeMood][name]}
  function supports(name){return name!=='blink'||activeMood!=='sleepy'}
  function usable(item){return item&&ready(item.asset)}
  function ready(asset){return preloads[asset]==='ready'&&!document.hidden&&!reduced()}
  function preloadMood(mood){idle(function(){assets(mood).forEach(preload)})}
  function assets(mood){var item=manifest[mood]||{},tail=item.tail||{};return[item.blink&&item.blink.asset,item.ears&&item.ears.asset,item.yawn&&item.yawn.asset,tail.left,tail.right].filter(Boolean)}
  function preload(asset){if(preloads[asset])return;preloads[asset]='loading';var image=new Image();image.onload=function(){preloads[asset]='ready'};image.onerror=function(){preloads[asset]='failed'};image.src=asset}
  function idle(work){later(work,0)}
  function reduced(){return window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches}
})(window.MichaseckeClient);
