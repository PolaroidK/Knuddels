// Rendert Spielstand und genau eine Handlungsanzeige; die Wiedergabe bestimmt den Ergebniszeitpunkt.
(function () {
  function byId(id) { return document.getElementById(id); }
  var resultId = null, protocolKey = null;
  function clock(value) {
    if (value === null || value === undefined) { return '–'; }
    value = Math.max(0, Math.floor(value / 1000));
    return Math.floor(value / 60) + ':' + String(value % 60).padStart(2, '0');
  }
  function person(prefix, player, active) {
    var name = byId(prefix + '-name'); name.textContent = player.nick; name.title = player.nick;
    byId(prefix + '-clock').textContent = clock(player.clock);
    byId(prefix + '-avatar').src = '../../assets/chess/pieces/512/' + (player.side === 'w' ? 'weiss' : 'schwarz') + '-koenig.png';
    byId(prefix + '-card').classList.toggle('active-player', active);
  }
  function captured(state) {
    var mine = [], theirs = [];
    (state.captured || []).forEach(function (piece) { (piece > 0 ? (state.side === 'w' ? theirs : mine) : (state.side === 'w' ? mine : theirs)).push(piece); });
    [['captured-by-you', mine], ['captured-by-opponent', theirs]].forEach(function (entry) {
      var host = byId(entry[0]); host.textContent = '';
      entry[1].forEach(function (piece) {
        var image = document.createElement('img'); image.className = 'captured-piece';
        image.src = '../../assets/chess/pieces/512/' + (piece > 0 ? 'weiss' : 'schwarz') + '-' + HogChessPieces.name(piece) + '.png';
        image.alt = (piece > 0 ? 'Weiß: ' : 'Schwarz: ') + HogChessPieces.label(piece); host.appendChild(image);
      });
    });
  }
  function message(state, ui) {
    var critical = window.HogGameNotice && HogGameNotice.critical(state);
    if (state.phase === 'finished' && !ui.busy) { return ''; }
    if (ui.error || critical) { return ui.error || critical; }
    if (ui.deciding) { return 'Umwandlungsfigur wählen'; }
    if (ui.busy) { return ui.awaiting ? 'Aktion wird übernommen …' : 'Zug wird angezeigt …'; }
    if (state.phase === 'finished') { return ''; }
    if (state.drawOffer === 'opponent') { return state.opponent.nick + ' bietet Remis an.'; }
    if (state.turn === 'you' && ui.selected !== null && !(state.legal || []).some(function (move) { return move.from === ui.selected; })) { return (state.check ? 'Schach · ' : '') + 'Diese Figur kann gerade nicht ziehen.'; }
    return (state.check ? 'Schach · ' : '') + (state.turn === 'you' ? ui.selected === null ? 'Figur wählen' : 'Zielfeld wählen' : state.opponent.nick + ' ist am Zug.');
  }
  function paint(state, ui) {
    var ended = state.phase === 'finished', status = byId('status');
    byId('game').hidden = false; status.textContent = message(state, ui); status.hidden = !status.textContent;
    status.classList.toggle('action-error', !!ui.error);
    person('player', state.player, !ended && ui.activeTurn === 'you'); person('opponent', state.opponent, !ended && ui.activeTurn === 'opponent');
    captured(state); HogChessMoves.render(state);
    if (protocolKey !== state.id + ':' + state.moves.length) { protocolKey = state.id + ':' + state.moves.length; byId('copy-pgn').textContent = 'Partieprotokoll kopieren'; }
    byId('draw').hidden = ended || state.drawOffer === 'you'; byId('draw').textContent = state.drawOffer === 'opponent' ? 'Annehmen' : 'Remis';
    byId('draw').title = state.drawOffer === 'opponent' ? 'Remisangebot annehmen' : 'Remis anbieten';
    byId('decline-draw').hidden = ended || state.drawOffer !== 'opponent'; byId('resign').hidden = ended;
    ['draw', 'decline-draw', 'resign'].forEach(function (id) { byId(id).disabled = ui.busy || ui.deciding; });
    if (!ended || resultId !== state.id) { byId('result-dialog').hidden = true; }
  }
  function result(state) {
    var scene = byId('result-dialog'), draw = state.result === '1/2-1/2', won = state.result === (state.side === 'w' ? '1-0' : '0-1');
    byId('result-title').textContent = draw ? 'Remis' : won ? 'Du gewinnst!' : 'Partie verloren';
    byId('result-reason').textContent = state.reason; scene.hidden = false;
    if (resultId === state.id) { return; } resultId = state.id;
    if (window.HogDefeat) { HogDefeat.play(state, state.result === (state.side === 'w' ? '0-1' : '1-0')); }
    if (!draw) { HogVictory.playForWinner({ id: state.id, phase: 'finished', winner: won ? 'you' : 'opponent', reason: state.reason }, { container: scene, sound: !!(window.Client && Client.pageData && Client.pageData.sound) }); }
  }
  window.HogChessView = { paint: paint, result: result };
}());
