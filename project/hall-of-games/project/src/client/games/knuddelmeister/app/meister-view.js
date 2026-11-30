// Rendert ausschließlich den übergebenen sichtbaren Stand und lokale Auswahl.
(function () {
  function el(id) { return document.getElementById(id); }
  function asset(file) { return HogAssetUrl(file); }
  function picture(state,piece) { var mine=piece*state.player.side>0,colour=mine?state.player.colour:state.opponent.colour; return asset('../../assets/figures/full/knuddel-'+colour+(Math.abs(piece)===2?'-king':'')+'.png'); }
  function patternText(card) { return card.steps.map(function (step) { var words=[]; if (step[0]) { words.push(Math.abs(step[0])+' nach '+(step[0]<0?'links':'rechts')); } if (step[1]) { words.push(Math.abs(step[1])+' nach '+(step[1]<0?'vorn':'hinten')); } return words.join(', '); }).join('; '); }
  function create(onSquare,onCard) {
    var squares=[],result=HogBoardResult.create({board:el('board'),actions:[el('replay')]}),resultKey=null;
    for (var field=0;field<25;field+=1) { (function (at) { var tile=document.createElement('button'); tile.type='button'; tile.dataset.field=at; tile.className='meister-square'; tile.onclick=function () { onSquare(at); }; el('board').appendChild(tile); squares[at]=tile; }(field)); }
    function card(id,owner,state,selected,disabled,slot) {
      var info=HogMeisterCards.get(id),root=document.createElement('button'),image=document.createElement('img'),name=document.createElement('span');
      root.type='button'; root.className='move-card'+(selected?' selected-card':''); root.dataset.card=id; root.dataset.owner=owner; root.dataset.slot=slot;
      root.disabled=disabled; root.setAttribute('aria-pressed',String(selected)); root.setAttribute('aria-label',info.name+(owner===state.player.seat?' · deine Karte: ':' · Bewegungsmuster der anderen Seite: ')+patternText(info));
      image.src=asset('assets/cards/'+id+'.png'); image.alt=''; image.draggable=false; if (owner!==state.player.seat) { image.className='reversed-pattern'; }
      name.textContent=info.name==='Gottesanbeterin'?'Gottes\u00adanbeterin':info.name;
      root.appendChild(image); root.appendChild(name); root.onclick=function () { onCard(id); }; return root;
    }
    function cards(state,selection,locked) {
      var own=el('own-cards'),rival=el('rival-cards'),exchange=el('exchange-card'),focused=document.activeElement,focusId=focused && focused.dataset && focused.dataset.card;
      own.textContent=''; rival.textContent=''; exchange.textContent='';
      state.hands[state.player.seat].forEach(function (id,index) { own.appendChild(card(id,state.player.seat,state,id===selection.card,locked || state.phase!=='active' || state.turn!=='you',index)); });
      state.hands[1-state.player.seat].forEach(function (id,index) { rival.appendChild(card(id,1-state.player.seat,state,false,true,index)); });
      exchange.appendChild(card(state.exchange,state.turnSeat,state,false,true,0));
      el('exchange-start').textContent='Eröffnung: '+(HogMeisterCards.get(state.exchange).start===0?'Türkis':'Orange');
      el('exchange-start').hidden=state.ply!==0;
      if (focusId) { Array.prototype.forEach.call(own.children,function (button) { if (button.dataset.card===focusId && !button.disabled) { button.focus(); } }); }
    }
    function render(state,selection,locked,status) {
      var active=state.phase==='active' && state.turn==='you' && !locked,legal=state.legal || [];
      el('game').hidden=false; el('status').textContent=status; el('status').hidden=state.phase==='finished';
      el('you-name').textContent=state.player.nick+' · Du'; el('rival-name').textContent=state.opponent.nick;
      el('you-name').title=state.player.nick; el('rival-name').title=state.opponent.nick;
      squares.forEach(function (tile,field) { var rect=HogMeisterSlots.rect(field,state.player.seat),piece=state.board[field],mine=piece*state.player.side>0;
        var target=active && legal.some(function (m) { return m.card===selection.card && m.from===selection.from && m.to===field && m.to!==null; });
        var source=active && selection.card && legal.some(function (m) { return m.card===selection.card && m.from===field; });
        tile.style.left=rect.left+'%'; tile.style.top=rect.top+'%'; tile.style.width=rect.size+'%'; tile.style.height=rect.size+'%';
        tile.className='meister-square'+(target?' legal-target':'')+(source?' legal-source':'')+(field===selection.from?' chosen-square':'');
        tile.disabled=!(source || target); tile.textContent='';
        tile.setAttribute('aria-label',HogMeisterSlots.label(field,state.player.seat)+(piece?': '+(mine?'dein ':'gegnerischer ')+(Math.abs(piece)===2?'Meister':'Schüler'):'')+(target?' · erlaubtes Ziel':'')+((field===2 || field===22)?' · Tempel':''));
        if (piece) { var img=document.createElement('img'); img.src=picture(state,piece); img.alt=''; img.draggable=false; tile.appendChild(img); }
      });
      cards(state,selection,locked);
      el('resign').hidden=state.phase==='finished'; el('resign').disabled=locked;
      el('pass').hidden=!(active && legal.length && legal[0].from===null && selection.card);
      el('pass').disabled=!selection.card;
      el('replay').hidden=state.phase!=='finished'; el('replay').disabled=locked;
      if (state.phase==='finished' && !locked && resultKey!==state.id) { resultKey=state.id; if (window.HogDefeat) { HogDefeat.forWinner(state); } result.show({title:state.winner==='you'?'Du gewinnst!':state.opponent.nick+' gewinnt.',detail:state.reason}); }
      if (state.phase!=='finished') { result.hide(); }
    }
    return {render:render,picture:picture};
  }
  window.HogMeisterView={create:create,picture:picture};
}());
