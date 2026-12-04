// Lokale Auswahl und Eingaben. Das gemeinsame Journal hält Animationen und Zustände zusammen.
(function () {
  var sounds = window.HogGameSounds && HogGameSounds.create();
  var state=null,selection={card:null,from:null},message='',view,playback,confirmation;
  function element(id) { return document.getElementById(id); }
  function status(locked) {
    if (message) { return message; } if (state.notice) { return state.notice; }
    if (locked) { return 'Der Zug wird gezeigt …'; }
    if (state.turn!=='you') { return state.opponent.nick+' ist am Zug.'; }
    if (!selection.card) { return 'Wähle eine Zugkarte'; }
    if (state.legal.length && state.legal[0].from===null) { return 'Keine Figur kann ziehen · Tausche eine Karte'; }
    if (!state.legal.some(function (m) { return m.card===selection.card; })) { return 'Mit dieser Karte ist kein Zug möglich · Wähle die andere'; }
    return selection.from===null?'Wähle Figur und Zielfeld':'Wähle das markierte Zielfeld';
  }
  function render(visual,locked) { state=visual; view.render(state,selection,locked,status(locked)); if (sounds) { if (locked) { sounds.pause(); } else { sounds.update({ id:state.id, active:state.phase==='active', myTurn:state.turn==='you', deadline:state.turnDeadline, outcome: state.phase==='finished' && state.winner==='you' && !state.abandoned ? 'won' : '', restored:state.restore }); } } }
  function request(action) {
    message=''; var sent=playback.request(function () { return HogMeisterTransport.move(Object.assign({matchId:state.id,ply:state.ply},action)); },'move');
    if (sent) { selection={card:null,from:null}; } return sent;
  }
  view=HogMeisterView.create(function (field) {
    if (playback.locked() || !state || state.turn!=='you') { return; }
    var action=state.legal.filter(function (m) { return m.card===selection.card && m.from===selection.from && m.to===field; })[0];
    if (action) { request(action); return; }
    if (state.legal.some(function (m) { return m.card===selection.card && m.from===field; })) { selection.from=selection.from===field?null:field; message=''; render(state,false); }
  },function (card) { if (playback.locked()) { return; } selection={card:card,from:null}; message=''; render(state,false); });
  playback=HogEventPlayback.create({
    render:render, accepts:function (visual,action) { return visual.phase==='active' && (action==='resign' || visual.turn==='you'); },
    animate:function (visual,event,done) { confirmation.reset(); var name=event.type==='move'?(event.captured?'piece-capture':'piece-place'):event.type==='pass'?'card-play':null, landed=name && window.HogSound?HogSound.cue(name):null; HogMeisterMotion.play(visual,event,function () { if (landed) { landed(); } done(); }); },
    apply:function (visual,event) {
      if (event.type==='move') { visual.board[event.from]=0; visual.board[event.to]=event.piece; }
      if (event.type==='move' || event.type==='pass') { var slot=visual.hands[event.seat].indexOf(event.card); visual.hands[event.seat][slot]=visual.exchange; visual.exchange=event.card; }
      visual.phase=event.phase; visual.turnSeat=event.turnSeat; visual.turn=event.turnSeat===visual.player.seat?'you':'opponent'; visual.ply=event.ply; visual.reason=event.reason; visual.winner=event.winner===null?null:event.winner===visual.player.id?'you':'opponent';
      selection={card:null,from:null}; message='';
    },error:function (text) { if (sounds && state && state.phase==='active') { sounds.error(); } message=text; if (state && state.phase!=='finished') { render(state,false); } }
  });
  confirmation=HogResignConfirmation.attach(element('resign'),function () { playback.request(function () { return HogMeisterTransport.resign(); },'resign'); });
  element('pass').onclick=function () { request({card:selection.card,from:null,to:null}); };
  element('replay').onclick=function () { if (!playback.locked()) { HogMeisterTransport.replay(); } };
  HogMeisterTransport.onState(function (next) { if (!state || next.id!==state.id || next.ply!==state.ply || next.phase==='finished') { message=''; } playback.receive(next); }); HogMeisterTransport.onError(playback.error);
  HogRuntimeActivity.interval(function () { var remaining=state && state.phase==='active' && state.turnDeadline ? Math.max(0,Math.ceil((state.turnDeadline-Date.now())/1000)) : null; element('timer').hidden=remaining===null; element('timer').textContent=remaining===null?'':'Zugzeit: '+remaining+' s'; },250);
  HogMeisterTransport.connect();
}());
