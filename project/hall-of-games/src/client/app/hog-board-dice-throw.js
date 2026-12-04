// Zeigt serverentschiedene Würfel als kurze, sichtbare Wurfbahn über einem Brett.
(function () {
  var active = null, runId = 0;
  function colour(value) { return value === 'turquoise' ? 'blue' : value || 'white'; }
  function asset(value, face) {
    var source = '../../assets/dice/hog-classic-3d/hog-classic-3d-' + colour(value) + '-' + face + '.png';
    return window.HogAssetUrl ? HogAssetUrl(source) : source;
  }
  function remove() { if (active && active.parentNode) { active.parentNode.removeChild(active); } active = null; }
  function play(board, values, diceColour, done) {
    var current = runId += 1, layer, box, size, startX, startY;
    if (!board || !values || !values.length) { done(); return; }
    remove(); box = board.getBoundingClientRect(); size = Math.round(Math.max(48, Math.min(82, box.width * .115)));
    startX = Math.round(box.width * .5); startY = Math.round(box.height + size * .55);
    layer = document.createElement('div'); layer.className = 'hog-board-dice-throw'; layer.setAttribute('aria-hidden', 'true');
    values.forEach(function (face, index) {
      var die = document.createElement('img'), landingX = Math.round(box.width * (.45 + index * .12)), landingY = Math.round(box.height * (.53 + (index % 2) * .04));
      die.className = 'hog-board-die'; die.src = asset(diceColour, face); die.alt = '';
      die.style.width = size + 'px'; die.style.height = size + 'px'; die.style.left = startX + 'px'; die.style.top = startY + 'px';
      var dx = landingX - startX, dy = landingY - startY;
      die.style.setProperty('--throw-x', dx + 'px'); die.style.setProperty('--throw-y', dy + 'px');
      die.style.setProperty('--throw-x-one', Math.round(dx * .33) + 'px'); die.style.setProperty('--throw-y-one', Math.round(dy * .26 - 62) + 'px');
      die.style.setProperty('--throw-x-two', Math.round(dx * .72) + 'px'); die.style.setProperty('--throw-y-two', Math.round(dy * .78 - 34) + 'px');
      die.style.setProperty('--throw-delay', (index * 75) + 'ms'); layer.appendChild(die);
    });
    board.appendChild(layer); active = layer;
    requestAnimationFrame(function () { if (current === runId && active === layer) { layer.classList.add('throwing'); } });
    setTimeout(function () { if (current !== runId) { return; } layer.classList.add('settled'); }, 1020);
    setTimeout(function () { if (current !== runId) { return; } remove(); done(); }, 1420);
  }
  window.HogBoardDiceThrow = { play:play };
}());
