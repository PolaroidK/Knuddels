// Verwaltet Auswahl, dosiertes Herausziehen, freie Ablage und serverautoritative Kontaktphysik.
HOG.game.createKnuddelturmMatch = function (geometry, physics) {
  var games = {}, sequence = 0, LAYERS = 12;
  function id(value) { return String(value); }
  function player(game, playerId) { return game.players.filter(function (entry) { return entry.id === id(playerId); })[0] || null; }
  function other(game, playerId) { return game.players.filter(function (entry) { return entry.id !== id(playerId); })[0] || null; }
  function gameFor(playerId) { return games[id(playerId)] || null; }
  function topLayer(game) { return game.blocks.reduce(function (top, block) { return Math.max(top, block.layer); }, 0); }
  function blockFor(game, blockId) { return game.blocks.filter(function (block) { return block.id === blockId; })[0] || null; }
  function legal(game, block) { var top = topLayer(game), layer = game.blocks.filter(function (entry) { return entry.layer === block.layer; }); return block.layer < top && layer.length > 1; }
  function viewBlock(block) { return { id:block.id, layer:block.layer, slot:block.slot, orientation:block.orientation, position:block.position }; }
  function placements(game) {
    var top = topLayer(game), filled = game.blocks.filter(function (block) { return block.layer === top; }).map(function (block) { return block.slot; }), layer = filled.length === 3 ? top + 1 : top;
    return [0, 1, 2].filter(function (slot) { return layer !== top || filled.indexOf(slot) === -1; }).map(function (slot) { var target = geometry.block('placement-' + layer + '-' + slot, layer, slot); return { layer:layer, slot:slot, orientation:target.orientation, position:target.position }; });
  }
  function heldView(game) {
    return { id:game.held.id, orientation:game.held.orientation, position:game.held.position, direction:game.heldDirection, force:game.heldForce, placementOptions:placements(game) };
  }
  function snapshot(game, playerId, notice) {
    var me = player(game, playerId), rival = other(game, playerId), active = game.turn === id(playerId), chosen = game.selectedId;
    return { id:game.id, phase:game.phase, turn:active ? 'you' : 'opponent', turnNick:player(game, game.turn).nick, players:game.players.map(function (entry) { return { id:entry.id, nick:entry.nick, colour:entry.colour, computer:entry.computer }; }), blocks:game.blocks.map(viewBlock), held:game.held ? heldView(game) : null, selectedId:chosen, legalBlockIds:active && game.phase === 'select' ? game.blocks.filter(function (block) { return legal(game, block); }).map(function (block) { return block.id; }) : [], canPull:active && game.phase === 'selected', canPlace:active && game.phase === 'holding', moves:game.moves, turnDeadline:game.turnDeadline || null, notice:notice || game.notice, result:game.phase === 'finished' ? { winner:game.winner === id(playerId) ? 'you' : 'opponent', reason:game.reason, collapsed:game.collapsed, fall:game.fall } : null, stability:game.stability.margin, tilt:game.physicsState.tilt };
  }
  function finish(game, winner, reason, collapsed, fall) { game.phase = 'finished'; game.winner = winner; game.reason = reason; game.collapsed = !!collapsed; game.fall = fall || { x:game.physicsState.tilt.x || 1, z:game.physicsState.tilt.z || 1 }; return { game:game, finished:true, notice:reason }; }
  function nextTurn(game, notice) { game.turn = other(game, game.turn).id; game.phase = 'select'; game.selectedId = null; game.notice = notice; return { game:game, notice:notice }; }
  function settle(game, impulse) { var result = physics.settle(game.blocks, game.physicsState, impulse); game.physicsState = result.state; game.stability = { margin:result.margin }; return result; }
  function start(players) {
    var list = HOG.core.playerColours.assign((players || []).map(function (entry) { return { id:id(entry.id), nick:String(entry.nick), colour:entry.colour || entry.options && entry.options.colour, computer:!!entry.computer }; })), seen = {}, game;
    if (list.length !== 2 || list.some(function (entry) { if (seen[entry.id] || gameFor(entry.id)) { return true; } seen[entry.id] = true; return false; })) { return { error:'Knuddelturm braucht zwei freie Spieler.' }; }
    game = { id:'tower-' + (++sequence), players:list, blocks:geometry.tower(LAYERS), turn:list[0].id, phase:'select', selectedId:null, held:null, heldDirection:0, heldForce:0, moves:0, physicsState:{ tilt:{ x:0, z:0 }, angularVelocity:{ x:0, z:0 } }, stability:{ margin:1 }, winner:null, reason:'', collapsed:false, fall:null, turnDeadline:null, notice:list[0].nick + ' beginnt am Turm.' };
    list.forEach(function (entry) { games[entry.id] = game; }); return { game:game, notice:game.notice };
  }
  function select(playerId, blockId) { var game = gameFor(playerId), block;
    if (!game || game.phase !== 'select' || game.turn !== id(playerId)) { return { error:'Du bist gerade nicht am Zug.' }; }
    block = blockFor(game, blockId); if (!block || !legal(game, block)) { return { error:'Dieser Klotz darf nicht herausgezogen werden.' }; }
    game.selectedId = block.id; game.phase = 'selected'; game.notice = player(game, playerId).nick + ' prüft einen Klotz.'; return { game:game, notice:game.notice };
  }
  function pull(playerId, direction, force) { var game = gameFor(playerId), block, result, amount;
    if (!game || game.phase !== 'selected' || game.turn !== id(playerId)) { return { error:'Wähle zuerst einen legalen Klotz.' }; }
    if (direction !== -1 && direction !== 1) { return { error:'Wähle eine Zugrichtung.' }; }
    amount = Number(force); if (!isFinite(amount) || amount < .2 || amount > 1) { return { error:'Wähle eine Zugkraft zwischen 20 und 100 Prozent.' }; }
    block = blockFor(game, game.selectedId); game.blocks = game.blocks.filter(function (entry) { return entry.id !== block.id; }); game.held = block; game.heldDirection = direction; game.heldForce = amount; game.selectedId = null; game.moves += 1;
    result = settle(game, physics.pullImpulse(block, direction, amount));
    if (!result.stable) { return finish(game, other(game, playerId).id, player(game, playerId).nick + ' bringt den Turm beim Herausziehen zum Einsturz.', true, result.fall); }
    game.phase = 'holding'; game.notice = player(game, playerId).nick + ' hält den Klotz. Wähle jetzt seine freie Ablageposition.'; return { game:game, notice:game.notice };
  }
  function place(playerId, layer, slot) { var game = gameFor(playerId), target, allowed, result, mover;
    if (!game || game.phase !== 'holding' || game.turn !== id(playerId) || !game.held) { return { error:'Du hältst gerade keinen Klotz.' }; }
    allowed = placements(game).filter(function (option) { return option.layer === Number(layer) && option.slot === Number(slot); })[0];
    if (!allowed) { return { error:'Diese Ablageposition ist nicht frei.' }; }
    target = geometry.block(game.held.id, allowed.layer, allowed.slot); game.blocks.push(target); game.held = null; result = settle(game, { x:0, z:0 }); mover = player(game, playerId);
    if (!result.stable) { return finish(game, other(game, playerId).id, mover.nick + ' setzt den Klotz auf – der Turm stürzt ein.', true, result.fall); }
    return nextTurn(game, mover.nick + ' legt sicher ab. ' + other(game, playerId).nick + ' ist am Zug.');
  }
  function timeout(playerId) { var game = gameFor(playerId); if (!game || game.phase === 'finished') { return { error:'Keine offene Partie.' }; } return finish(game, other(game, playerId).id, player(game, playerId).nick + ' lässt die Zugzeit verstreichen.', false); }
  function resign(playerId, notice) { var game = gameFor(playerId); if (!game || game.phase === 'finished') { return { error:'Keine aktive Partie.' }; } return finish(game, other(game, playerId).id, notice || player(game, playerId).nick + ' gibt auf.', false); }
  return { start:start, select:select, pull:pull, place:place, timeout:timeout, resign:resign, snapshot:snapshot, getGame:gameFor, placements:placements, remove:function (game) { if (game) { game.players.forEach(function (entry) { delete games[entry.id]; }); } }, activeGameCount:function () { return Object.keys(games).filter(function (key) { return games[key].players[0].id === key && games[key].phase !== 'finished'; }).length; } };
};
