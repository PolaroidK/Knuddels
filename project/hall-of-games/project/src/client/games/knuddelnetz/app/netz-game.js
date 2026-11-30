// Ein lokaler Auswahlzustand; autoritative Snapshots und Journal sperren Doppelaktionen.
(function () {
  var sounds = window.HogGameSounds && HogGameSounds.create();
  var state=null,selection=empty(),message='',initialRoll=false,view,playback,confirmation;
  function empty() { return {source:null,tile:null,rotation:0,mirrored:false,cell:null}; }
  function el(id) { return document.getElementById(id); }
  function blocked() { return initialRoll || playback.locked(); }
  function status(locked) {
    var p=state.players[state.you],remaining=4-[1,2,4,8].filter(function (bit) { return !!(p.used & bit); }).length;
    if (message) { return message; }if (state.notice) { return state.notice; }
    if (locked) { return 'Die Aktion wird gezeigt …'; }
    if (p.ready) { return 'Deine Runde ist abgeschlossen – warte auf die andere Seite.'; }
    if (selection.cell!==null && selection.tile!==null) {
      var checked=HogNetzPlacement(HogNetzTiles,HogNetzGeometry).check(p.board,selection.tile,selection.cell,selection.rotation,selection.mirrored);
      return checked.valid?'Feld '+HogNetzGeometry.label(selection.cell)+' – bestätige mit „Teil setzen“':checked.error;
    }
    if (!remaining || p.canFinish) { return 'Runde '+state.round+' von 7 – du kannst die Runde abschließen'; }
    return 'Runde '+state.round+' von 7 – setze '+(remaining===1?'ein Streckenteil':remaining+' Streckenteile');
  }
  function paint(visual,locked) { state=visual;view.render(state,selection,locked || initialRoll,status(locked || initialRoll)); if (sounds) { if (locked || initialRoll) { sounds.pause(); } else { var p=state.players[state.you];sounds.update({id:state.id,active:state.phase==='active',myTurn:!p.ready,deadline:p.deadline,outcome:state.phase==='finished' && (state.winner==='you' || state.players.length===1 && state.reason==='Sieben Runden sind gespielt.') ? 'won' : '',restored:state.restore}); } } }
  function refresh() { if (state) { paint(state,blocked()); } }
  function choosePart(source,tile) { if (!state || blocked() || state.phase!=='active') { return; }selection={source:source,tile:tile,rotation:0,mirrored:false,cell:null};message='';refresh(); }
  view=HogNetzView.create(function (cell) { if (!state || blocked() || selection.tile===null) { return; }selection.cell=cell;message='';refresh(); },choosePart);
  playback=HogEventPlayback.create({render:paint,
    accepts:function (visual,action) { return !initialRoll && visual.phase==='active' && (action==='resign' || !visual.players[visual.you].ready); },
    animate:function (visual,event,done) { confirmation.reset();var landed=event.type==='place' && window.HogSound?HogSound.cue('piece-place'):null;HogNetzMotion.play(visual,event,function () { if (landed) { landed(); }done(); }); },
    apply:function (visual,event) {
      var p=visual.players[event.seat];
      if (event.type==='place') { p.board[event.cell]=[event.tile,event.rotation,event.mirrored?1:0,event.round];if (event.source.charAt(0)==='d') { p.used|=Math.pow(2,Number(event.source.slice(1))); } else { p.specials.push(event.tile);p.specialRound=true; } }
      if (event.type==='ready') { p.ready=true; }
      if (event.type==='round') { visual.round=event.round;visual.dice=event.dice;visual.players.forEach(function (person) { person.used=0;person.ready=false;person.specialRound=false; }); }
      if (event.type==='finish' || event.seat===visual.you || event.type==='round') { selection=empty();message=''; }
    },error:function (text) { if (sounds && state && state.phase==='active') { sounds.error(); }message=text;refresh(); }
  });
  function request(type,extra) {
    if (!state || blocked()) { return false; }message='';var p=state.players[state.you];
    return playback.request(function () { return HogNetzTransport[type](Object.assign({matchId:state.id,round:state.round,revision:p.revision},extra || {})); },type);
  }
  el('rotate').onclick=function () { if (!blocked() && selection.tile!==null) { selection.rotation=(selection.rotation+1)%4;message='';refresh(); } };
  el('mirror').onclick=function () { if (!blocked() && selection.tile!==null) { selection.mirrored=!selection.mirrored;message='';refresh(); } };
  el('commit').onclick=function () { if (!el('commit').disabled) { request('place',{source:selection.source,cell:selection.cell,rotation:selection.rotation,mirrored:selection.mirrored}); } };
  el('ready').onclick=function () { request('ready'); };
  el('replay').onclick=function () { if (!blocked()) { HogNetzTransport.replay(); } };
  el('rival-zoom').onclick=function () { el('rival-dialog').showModal(); };
  el('close-rival').onclick=function () { el('rival-dialog').close();el('rival-zoom').focus(); };
  confirmation=HogResignConfirmation.attach(el('resign'),function () { request('resign'); });
  HogNetzTransport.onState(function (next) {
    var first=!state || next.id!==state.id;
    if (state && (next.id!==state.id || next.players[next.you].revision!==state.players[state.you].revision)) { message=''; }
    if (first && next.phase==='active') { initialRoll=true;playback.receive(next);HogNetzMotion.roll(next.dice,function () { initialRoll=false;refresh(); }); }
    else { playback.receive(next); }
  });
  HogNetzTransport.onError(playback.error);
  HogRuntimeActivity.interval(function () {
    var p=state && state.players[state.you],remaining=p && state.phase==='active' && p.deadline && !p.ready?Math.max(0,Math.ceil((p.deadline-Date.now())/1000)):null;
    el('timer').hidden=remaining===null;el('timer').textContent=remaining===null?'':'Entscheidungszeit: '+remaining+' s';
  },250);
  HogNetzTransport.connect();
}());
