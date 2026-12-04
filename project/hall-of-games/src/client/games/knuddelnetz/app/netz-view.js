// Rendert Hand, eigene Wertung und offene Gegenseite ohne den Spielzustand zu verändern.
(function () {
  function create(chooseField,choosePart) {
    function el(id) { return document.getElementById(id); }
    function points(value) { return value+' '+(Math.abs(value)===1?'Punkt':'Punkte'); }
    var board=HogNetzBoard.create(el('board'),chooseField),rival=HogNetzBoard.create(el('rival-board'),null,true),large=HogNetzBoard.create(el('rival-large'),null,false);
    var result=HogBoardResult.create({board:el('board-stage'),actions:[el('replay')]}),resultId='',buttons={};
    function partButton(item,target) {
      var button=document.createElement('button');button.type='button';button.dataset.source=item.source;button.className='netz-part';
      button.appendChild(HogNetzBoard.image([item.tile,0,0]));var label=document.createElement('span');label.textContent=item.source.charAt(0)==='d'?'Teil '+(Number(item.source.slice(1))+1):HogNetzTiles.get(item.tile).name;button.appendChild(label);
      button.onclick=function () { choosePart(item.source,item.tile); };target.appendChild(button);buttons[item.source]=button;return button;
    }
    function palette(state,selection,locked) {
      var p=state.players[state.you],focused=document.activeElement && document.activeElement.dataset && document.activeElement.dataset.source;
      state.dice.forEach(function (face,index) {
        var source='d'+index,tile=HogNetzTiles.face(index,face),button=buttons[source];
        if (!button || button.dataset.tile!==String(tile)) { if (button) { button.remove(); }button=partButton({source:source,tile:tile},el('palette'));button.dataset.tile=String(tile); }
        var used=!!(p.used & Math.pow(2,index));button.disabled=locked || used || p.ready;
        button.classList.toggle('used',used);button.classList.toggle('selected',selection.source===source);button.setAttribute('aria-pressed',selection.source===source?'true':'false');
        button.setAttribute('aria-label','Würfelteil '+(index+1)+': '+HogNetzTiles.get(tile).name+(used?', bereits gesetzt':''));
        button.querySelector('span').textContent=used?'Gesetzt':'Teil '+(index+1);
        el('palette').appendChild(button);
      });
      HogNetzTiles.specials.forEach(function (tile) {
        var source='s'+tile,button=buttons[source] || partButton({source:source,tile:tile},el('special-palette')),used=p.specials.indexOf(tile)>=0;
        button.disabled=locked || used || p.specialRound || p.specials.length>=3 || p.ready;
        button.classList.toggle('used',used);button.classList.toggle('selected',selection.source===source);button.setAttribute('aria-pressed',selection.source===source?'true':'false');
        button.setAttribute('aria-label',HogNetzTiles.get(tile).name+(used?', bereits verwendet':''));
      });
      el('special-summary').textContent=p.specialRound?'Spezialstück dieser Runde verwendet':'Spezialstücke · noch '+(3-p.specials.length);
      if (focused && buttons[focused] && !buttons[focused].disabled && buttons[focused].focus) { buttons[focused].focus(); }
    }
    function score(player) {
      var target=el('score-sheet'),keys=['networks','highway','railway','centres','errors','total'],labels=['Verbundene Ausgänge','Längste Straße','Längste Schiene','Mittelfelder','Offene Enden','Gesamt'],slots=HogNetzGeometry.scoreSheet;
      target.textContent='';keys.forEach(function (key,row) {
        var node=document.createElement('span'),value=(key==='errors'?'-':'')+player.score[key];node.textContent=value;node.className='netz-score-value';
        node.style.left=(slots.valueX/slots.width*100)+'%';node.style.top=((slots.rowTop+slots.rowHeight*row+slots.valueY)/slots.height*100)+'%';node.setAttribute('aria-label',labels[row]+': '+value);target.appendChild(node);
      });
    }
    function render(state,selection,locked,message) {
      var p=state.players[state.you],other=state.players[1-state.you],finished=state.phase==='finished',blocked=locked || finished;
      el('game').hidden=false;el('own-name').textContent=p.nick;el('own-name').title=p.nick;el('own-score').textContent=points(p.score.total);el('own-score').hidden=finished && !locked;
      el('status').hidden=finished && !locked;el('status').textContent=message;palette(state,selection,blocked);board.render(p,selection,blocked);score(p);
      el('rival-panel').hidden=!other;
      el('palette').parentNode.classList.toggle('solo',!other);
      if (other) { el('rival-name').textContent=other.nick;el('rival-name').title=other.nick;el('rival-score').textContent=points(other.score.total);el('rival-score').hidden=finished && !locked;rival.render(other,null,true);large.render(other,null,true);el('rival-dialog-name').textContent=other.nick; }
      el('selected-name').textContent=selection.tile===null?'Streckenteil wählen':HogNetzTiles.get(selection.tile).name;
      var active=selection.tile!==null && !p.ready && !blocked,valid=active && selection.cell!==null && HogNetzPlacement(HogNetzTiles,HogNetzGeometry).check(p.board,selection.tile,selection.cell,selection.rotation,selection.mirrored).valid;
      var closingRound=p.canFinish && selection.tile===null;
      el('rotate').disabled=!active;el('mirror').disabled=!active;el('commit').disabled=!valid;el('commit').hidden=p.ready || finished || closingRound;
      el('ready').hidden=!p.canFinish || p.ready || finished;el('ready').disabled=blocked;el('ready').classList.toggle('netz-primary',!active);el('commit').classList.toggle('netz-primary',active);
      el('resign').hidden=finished;el('resign').disabled=blocked;el('replay').hidden=!finished;el('replay').disabled=locked;
      el('specials').hidden=finished || p.ready;el('selected-name').hidden=finished || p.ready || closingRound;el('rotate').hidden=finished || p.ready || closingRound;el('mirror').hidden=finished || p.ready || closingRound;
      if (finished && !locked && resultId!==state.id) {
        resultId=state.id;if (window.HogDefeat) { HogDefeat.forWinner(state); }var completed=state.reason==='Sieben Runden sind gespielt.',title=other?(state.winner===null?'Unentschieden':state.winner==='you'?'Du gewinnst!':'Die andere Seite gewinnt'):completed?'Dein Netz ist fertig':'Partie beendet';
        result.show({title:title,detail:state.reason+' '+points(p.score.total)+(other?' · '+other.nick+': '+points(other.score.total):'')+'. Die Einzelwertung findest du unter „Wertung ansehen“.'});
      } else if (!finished) { result.hide(); }
    }
    return {render:render};
  }
  window.HogNetzView={create:create};
}());
