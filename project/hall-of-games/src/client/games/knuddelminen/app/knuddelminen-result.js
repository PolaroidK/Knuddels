// Zeigt das persönliche Minenergebnis und vertont es nach der Aufdeckanimation.
(function () {
  var latest;
  function el(id) { return document.getElementById(id); }
  function outcome(next) {
    if (next.solo) { return next.result && next.result.outcome === 'cleared' ? { title: 'Gewonnen!', detail: 'Du hast das Minenfeld vollständig geräumt.' } : next.result && next.result.outcome === 'mine' ? { title: 'Verloren', detail: 'Du hast eine Mine erwischt.' } : { title: 'Partie beendet', detail: 'Du hast die Partie aufgegeben.' }; }
    if (next.winner === next.me.id) { return { title: 'Gewonnen!', detail: 'Du hast das Duell für dich entschieden.' }; }
    if (!next.winner) { return { title: 'Unentschieden', detail: 'Ihr habt gleich viele sichere Felder aufgedeckt.' }; }
    return { title: 'Verloren', detail: next.me.outcome === 'mine' ? 'Du hast eine Mine erwischt.' : 'Dein Gegner hat das Duell gewonnen.' };
  }
  function render(next) {
    var done = next.phase === 'finished', result = done ? outcome(next) : null;
    latest = next; el('outcome').hidden = !result;
    if (result) { el('outcome-title').textContent = result.title; el('outcome-detail').textContent = result.detail; }
    if (done && window.HogVictory) { el('outcome').style.position = 'relative'; HogVictory.playForWinner({ id: next.id, phase: next.phase, winner: (next.solo ? next.result && next.result.outcome === 'cleared' : next.winner === next.me.id) ? 'you' : null }, { container: el('outcome'), sound: !!(window.Client && Client.pageData && Client.pageData.sound) }); }
    if (done && window.HogDefeat) {
      var audible = window.HogSound && HogSound.enabled(), generation = window.HogSound && HogSound.generation();
      var lost = next.solo ? !!(next.result && next.result.outcome === 'mine') : !!next.winner && next.winner !== next.me.id;
      window.setTimeout(function () { if (audible && generation === HogSound.generation() && latest.id === next.id && latest.phase === 'finished') { HogDefeat.play(next, lost); } }, 260);
    }
  }
  window.HogMinesResult = { render: render };
}());
