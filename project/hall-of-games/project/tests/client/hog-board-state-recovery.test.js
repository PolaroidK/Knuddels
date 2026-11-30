const test = require('node:test'), assert = require('node:assert/strict');
for (const [id, name, dice] of [['knuddelgans','HogGansBoard',[1,2]],['knuddelleiter','HogLeiterBoard',3]]) {
  test(id + ' übernimmt eine größere Ereignislücke erst nach der laufenden Animation', () => {
    const { fixture } = require('../games/' + id + '/' + (id === 'knuddelgans' ? 'gans' : 'leiter') + '-client-fixture'), f = fixture(), drawn = [], movement = [];
    const board = f.context[name], originalRender = board.render;
    board.render = (root, state) => { drawn.push(JSON.parse(JSON.stringify(state))); originalRender(root,state); };
    board.animate = (...args) => movement.push(args);
    f.send(); f.match.roll(f.players[0].id,dice); f.send(); assert.equal(f.rolls.length,1);
    const initial=f.match.snapshot(f.game,f.players[0].id), before=f.clears();
    f.send({...initial,players:[{...initial.players[0],position:50},initial.players[1]],events:[{seq:29,type:'move',player:f.players[0].id,to:50}],eventSeq:30});
    f.send({...initial,players:[{...initial.players[0],position:55},initial.players[1]],events:[{seq:31,type:'move',player:f.players[0].id,to:55}],eventSeq:31});
    assert.equal(f.clears(),before,'Die laufende Würfelanimation muss weiterlaufen.'); f.flush(); assert.equal(drawn.at(-1).players[0].position,55);
    assert.equal(movement.length,0,'Unvollständige ältere Zugfolgen dürfen nicht vom falschen Ausgangspunkt starten.');
  });
}
