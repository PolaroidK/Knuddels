// Steuert Kachelauswahl, eindeutige Pfadvorschau und den bestätigten Zug.
(function () {
  var sounds = window.HogGameSounds && HogGameSounds.create();
  var state = null, rotations = [], selected = null, animating = false, lastMoveKey = '', positionKey = '', queuedState = null, requestPending = false;
  function el(id) { return document.getElementById(id); }
  function me() { return state && state.players.filter(function (entry) { return entry.id === state.playerId; })[0]; }
  function ended() { var player = me(); return state.phase === 'finished' || player && !player.alive; }
  function canPlay() { var player = me(); return !!(!animating && !requestPending && state && state.phase === 'active' && state.turn === 'you' && player && player.alive); }
  function target() { var player = me(); return player ? player.x + ':' + player.y : ''; }
  function entryPort() { var player = me(); return player ? player.entry : null; }
  function selectedTile() { return selected === null || !state || !state.hand ? null : state.hand[selected]; }
  function selectedRotation() { return selected === null ? 0 : (rotations[selected] || 0); }
  function rotationSignature(tile, value) { return tile.connections.map(function (unused, entry) { var route = HogPathsRoutes.route({ connections: tile.connections, rotation: value }, entry); return route ? route.exit : ''; }).join(','); }
  function availableRotations(tile) { var signatures = {}, values = []; if (!tile) { return values; } [0, 1, 2, 3].forEach(function (value) { var signature = rotationSignature(tile, value); if (!signatures[signature]) { signatures[signature] = true; values.push(value); } }); return values; }
  function updateSelectionInfo() {
    var tile = selectedTile(), info = tile ? HogPathsBoard.describe(tile, selectedRotation(), entryPort()) : null, options = availableRotations(tile);
    el('rotate').disabled = !canPlay() || !info || options.length < 2;
    el('tile-name').textContent = info ? info.label : ''; el('tile-detail').textContent = info ? info.detail : '';
    el('rotation-label').hidden = !info || !selectedRotation(); el('rotation-label').textContent = 'Drehung: ' + (selectedRotation() * 90) + '°';
    el('game').dataset.phase = ended() && !animating ? 'finished' : 'active';
    el('replay').hidden = !ended() || animating; el('resign').hidden = ended();
    el('turn').hidden = ended() && !animating;
    el('turn').textContent = (window.HogGameNotice && HogGameNotice.critical(state)) || (animating ? 'Knuddel folgt dem Weg …' : requestPending ? 'Weg wird gesetzt …' : state.turn !== 'you' ? (state.turnNick || 'Gegner') + ' legt eine Kachel' : selected === null ? 'Wegkachel wählen' : 'Weg prüfen · drehen oder setzen');
  }
  function playerCard(player) { var card = document.createElement('article'), pawn = document.createElement('img'), name = document.createElement('span'); card.className = 'player-card colour-' + player.colour + (player.id === state.playerId ? ' mine' : '') + (player.alive ? '' : ' out'); pawn.src = window.HogAssetUrl ? HogAssetUrl('../../assets/figures/full/knuddel-' + player.colour + '.png') : '../../assets/figures/full/knuddel-' + player.colour + '.png'; pawn.alt = ''; card.appendChild(pawn); name.textContent = player.nick + (player.alive ? '' : ' · raus'); name.title = name.textContent; card.appendChild(name); return card; }
  function updatePreview() { var tile = selectedTile(), player = me(); HogPathsBoard.showPreview(el('board'), target(), tile, selectedRotation(), entryPort(), player && player.colour); el('commit').disabled = !canPlay() || tile === null; updateSelectionInfo(); }
  function select(index) { if (!canPlay() || index < 0 || index >= state.hand.length) { return; } selected = index; el('notice').textContent = ''; renderHand(); updatePreview(); }
  function rotate() { var options = availableRotations(selectedTile()), current; if (!canPlay() || options.length < 2) { return; } current = options.indexOf(selectedRotation()); rotations[selected] = options[(current + 1) % options.length]; renderHand(); updatePreview(); }
  function renderHand() {
    var hand = el('hand'), player = me(); hand.textContent = '';
    (state.hand || []).forEach(function (tile, index) {
      var isSelected = selected === index, tileRotation = isSelected ? selectedRotation() : 0, card = document.createElement('button'), piece = HogPathsBoard.preview(tile, tileRotation, isSelected ? entryPort() : null, isSelected && player ? player.colour : null), info = HogPathsBoard.describe(tile, tileRotation, isSelected ? entryPort() : null), secondaryHandled = false;
      function rotateBySecondaryInput(event) { event.preventDefault(); if (!canPlay()) { return; } select(index); rotate(); }
      card.type = 'button'; card.draggable = canPlay(); card.className = 'hand-tile' + (isSelected ? ' selected' : ''); card.disabled = !canPlay(); card.setAttribute('aria-label', info.label + ': ' + info.detail); card.setAttribute('aria-pressed', isSelected ? 'true' : 'false'); card.appendChild(piece);
      card.onclick = function () { select(index); };
      card.onpointerdown = function (event) { if (event.button !== 2) { return; } secondaryHandled = true; rotateBySecondaryInput(event); };
      card.onauxclick = function (event) { if (event.button === 2) { event.preventDefault(); } };
      card.oncontextmenu = function (event) { event.preventDefault(); if (!secondaryHandled) { rotateBySecondaryInput(event); } };
      card.ondragstart = function (event) { if (!canPlay()) { event.preventDefault(); return; } event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', String(index)); select(index); };
      hand.appendChild(card);
    });
  }
  function showFinish() { HogPathsResult.show(state, animating, me()); if (!animating && sounds) { sounds.update({id:state.id,active:state.phase==='active' && !!(me() && me().alive),myTurn:state.turn==='you',deadline:state.turnDeadline,restored:state.restore}); } }
  function renderBoard() { HogPathsBoard.render(el('board'), state, { target: target(), canPlace: canPlay(), skipPawn: animating && state.lastMove && state.lastMove.player, onDrop: function (position, index) { if (position !== target()) { el('notice').textContent = 'Lege die Kachel direkt auf das freie Feld deines Knuddels.'; return; } select(Number(index)); } }); updatePreview(); }
  function render(next) { var snapshot = JSON.parse(JSON.stringify(next)); delete snapshot.notice; var nextKey = JSON.stringify(snapshot); if (animating) { if (nextKey !== positionKey || window.HogGameNotice && HogGameNotice.critical(next)) { queuedState = next; } return; } if (nextKey === positionKey && !requestPending) { state.notice = next.notice; updateSelectionInfo(); return; } if (sounds) { sounds.pause(); } var known = state && state.id === next.id, landed = null; positionKey = nextKey; requestPending = false; var moveKey = next.lastMove ? next.id + ':' + next.lastMove.player + ':' + next.lastMove.trace.map(function (step) { return step.x + ',' + step.y + ',' + step.entry + ',' + step.exit; }).join('|') : '', moving = moveKey && moveKey !== lastMoveKey, mover; state = next; selected = null; rotations = (state.hand || []).map(function () { return 0; }); animating = !!moving; if (moving) { lastMoveKey = moveKey; mover = state.players.filter(function (player) { return player.id === state.lastMove.player; })[0]; if (known && !next.restore && window.HogSound) { landed = HogSound.cue(mover && !mover.alive ? 'piece-capture' : 'piece-place'); } } el('game').hidden = false; el('game').dataset.phase = state.phase; el('notice').hidden = state.phase === 'finished'; el('turn').hidden = state.phase === 'finished'; el('notice').textContent = '';  el('players').textContent = ''; state.players.forEach(function (player) { el('players').appendChild(playerCard(player)); }); el('hand-note').textContent = ''; showFinish(); el('resign').hidden = state.phase !== 'active'; el('replay').hidden = state.phase !== 'finished'; renderBoard(); renderHand(); updateSelectionInfo(); if (moving) { HogPathsBoard.animateMove(el('board'), state.lastMove, mover).then(function () { animating = false; if (landed) { landed(); } renderBoard(); renderHand(); updateSelectionInfo(); showFinish(); if (queuedState) { var latest = queuedState; queuedState = null; render(latest); } }); } }
  el('commit').onclick = function () { if (!canPlay() || selectedTile() === null) { return; } requestPending = true; renderHand(); updatePreview(); el('commit').disabled = true;  HogPathsTransport.place(selected, selectedRotation()); };
  el('rotate').onclick = rotate; HogResignConfirmation.attach(el('resign'), function () { return HogPathsTransport.resign(); }); el('replay').onclick = function () { HogPathsTransport.replay(); }; HogPathsTransport.onState(render); HogPathsTransport.onError(function (error) { if (sounds && state && !ended()) { sounds.error(); } el('notice').textContent = error.message || 'Das war gerade nicht möglich.'; requestPending = false; renderHand(); updatePreview(); }); el('version').textContent = window.Client && Client.pageData ? 'v' + Client.pageData.version : ''; HogPathsTransport.connect();
}());
