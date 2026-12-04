// Ein Auswahlzustand; Bestätigung, Journal und Klänge folgen dem gemeinsamen HOG-Vertrag.
(function () {
  var state=null,selected=null,message='',view,playback,confirmation;
  var rules=HogDominoRules(HogDominoTiles),sounds=window.HogGameSounds && HogGameSounds.create();
  function el(id) { return document.getElementById(id); }
  function status(locked) {
    if (message) { return message; }if (state.notice) { return state.notice; }
    if (locked) { return 'Der Spielzug wird gezeigt …'; }
    if (state.turn!==0) { return state.players[state.turn].nick+' ist am Zug.'; }
    if (state.canDraw) { return 'Ziehe einen Stein.'; }
    if (state.canPass) { return state.stockCount?'Auch der gezogene Stein passt nicht – passe.':'Kein Stein passt und der Vorrat ist leer – passe.'; }
    if (!state.chain.length) { return 'Lege deinen Startstein in die Mitte.'; }
    if (selected!==null && !rules.moves([selected],state.chain,state.opening).length) { return 'Dieser Stein passt an kein offenes Ende.'; }
    return selected===null?'Lege einen passenden Stein an.':'Wähle das passende Ende zum Anlegen.';
  }
  function paint(visual,locked) {
    state=visual;view.render(state,selected,locked,status(locked));
    if (sounds) {
      if (locked) { sounds.pause(); }
      else { sounds.update({id:state.id,active:state.phase==='active',myTurn:state.turn===0,outcome:state.outcome,restored:state.restored}); }
    }
  }
  function refresh() { if (state) { paint(state,playback.locked()); } }
  function choose(tile) { if (!state || state.phase!=='active' || state.turn!==0 || playback.locked()) { return; }selected=tile;message='';refresh(); }
  view=HogDominoView.create(choose);
  playback=HogEventPlayback.create({render:paint,
    accepts:function (visual,action) { return visual.phase==='active' && (action==='resign' || visual.turn===0); },
    animate:function (visual,event,done) { confirmation.reset();if (event.type==='pass') { message=visual.players[event.seat].nick+' passt.';refresh(); }HogDominoMotion.play(view,visual,event,done); },
    apply:function (visual,event) { HogDominoProjection.apply(visual,event);if (event.seat===0 || event.type==='finish') { selected=null; }message=''; },
    error:function (text) { message=text;if (sounds) { sounds.error(); }refresh(); }});
  function request(type,extra) {
    if (!state || playback.locked()) { return; }message='';
    playback.request(function () { return HogDominoTransport.send(type,Object.assign({matchId:state.id,revision:state.revision},extra || {})); },type);
  }
  ['left','right'].forEach(function (side) { el(side+'-end').onclick=function () {
    if (!state || playback.locked()) { return; }
    if (selected===null) { view.board.pan(side,true);return; }
    request('place',{tile:selected,side:state.chain.length?side:'start'});
  }; });
  el('draw').onclick=function () { request('draw'); };el('pass').onclick=function () { request('pass'); };
  el('selection-clear').onclick=function () { selected=null;message='';refresh(); };
  el('zoom').onchange=function () { if (state && !playback.locked()) { view.board.zoom(this.value,state); } };
  el('replay').onclick=function () { if (state && state.phase==='finished' && !playback.locked()) { HogDominoTransport.send('replay'); } };
  confirmation=HogResignConfirmation.attach(el('resign'),function () { request('resign'); });
  HogDominoTransport.onState(function (next) {
    if (!state || next.id!==state.id) { selected=null;message=''; }
    else if (next.revision!==state.revision) { message=''; }
    playback.receive(next);
  });
  HogDominoTransport.onError(playback.error);
  window.addEventListener('resize',function () { if (state && !playback.locked()) { view.board.render(state); } });
  HogDominoTransport.connect();
}());
