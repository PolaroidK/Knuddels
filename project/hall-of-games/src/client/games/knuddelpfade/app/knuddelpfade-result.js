// Zeigt den persönlichen Pfadabschluss nach der letzten sichtbaren Bewegung.
(function () {
  function el(id) { return document.getElementById(id); }
  function finishText(state) { return state.phase !== 'finished' ? 'Du bist ausgeschieden' : state.winner === 'you' ? 'Du bleibst auf dem Brett und gewinnst!' : state.winner === 'draw' ? 'Kein Knuddel bleibt auf dem Brett.' : 'Die Partie ist beendet.'; }
  function show(state, animating, player) { var finished = (state.phase === 'finished' || player && !player.alive) && !animating; el('finish-summary').hidden = !finished; if (!finished) { return; } if (window.HogDefeat) { HogDefeat.play(state, state.phase === 'finished' ? state.winner === 'opponent' : !!(player && !player.alive)); } el('finish-title').textContent = finishText(state); el('finish-copy').textContent = state.phase !== 'finished' ? 'Die übrigen Spielenden setzen die Partie fort.' : state.notice || 'Der letzte Wegzug hat die Partie entschieden.'; if (state.phase === 'finished' && window.HogVictory) { HogVictory.playForWinner(state, { container: el('finish-summary').closest('.hog-board-result'), sound: !!(window.Client && Client.pageData && Client.pageData.sound) }); } }
  window.HogPathsResult = { show: show };
}());
