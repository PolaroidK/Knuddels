// Trefferflächen liegen auf den gemessenen Druckzentren beider Originalblätter (1600 Einheiten).
(function () {
  var centres = [248,358,468,579,689,800,910,1020,1131,1241,1351];
  function el(id) { return document.getElementById(id); }
  function rowView(state, row, locked, choose) {
    var article = document.createElement('article'), label = document.createElement('strong'), meta = document.createElement('div'), crosses = document.createElement('small'), score = document.createElement('em'), cells = document.createElement('div');
    var marks = state.sheet.rows[row.id], last = marks.length ? row.values.indexOf(marks[marks.length - 1]) : -1;
    article.className = 'score-row row-' + row.id + (state.lockedRows[row.id] ? ' locked' : ''); label.className = 'row-heading'; label.textContent = row.label;
    meta.className = 'row-meta'; meta.setAttribute('aria-label', row.label + ': ' + marks.length + (marks.length === 1 ? ' Kreuz, ' : ' Kreuze, ') + (state.rowScores[row.id] || 0) + ((state.rowScores[row.id] || 0) === 1 ? ' Punkt' : ' Punkte'));
    crosses.textContent = marks.length + ' ×'; score.textContent = (state.rowScores[row.id] || 0) + ' P'; meta.appendChild(crosses); meta.appendChild(score); cells.className = 'number-track';
    row.values.forEach(function (value, index) {
      var button = document.createElement('button'), crossed = marks.indexOf(value) >= 0, skipped = !crossed && index < last;
      var offered = !locked && (state.whiteOptions.concat(state.colourOptions)).some(function (option) { return option.rowId === row.id && option.value === value; });
      button.type = 'button'; button.style.left = centres[index] / 16 + '%';
      button.className = crossed ? 'crossed' : skipped ? 'skipped' : offered ? 'available' : ''; button.disabled = crossed || !offered;
      button.setAttribute('aria-label', row.label + ' ' + value + (crossed ? ', gekreuzt' : skipped ? ', übersprungen' : offered ? ', kreuzen' : ', noch nicht möglich'));
      button.addEventListener('click', function () { if (offered) { choose(row.id, value); } }); cells.appendChild(button);
    });
    article.appendChild(label); article.appendChild(meta); article.appendChild(cells);
    if (state.lockedRows[row.id]) { article.classList.add('locked'); label.textContent += ' 🔒'; }
    return article;
  }
  function render(state, locked, choose) {
    var root = el('rows'), misses = el('misses'); root.textContent = ''; misses.textContent = '';
    state.rows.forEach(function (row) { root.appendChild(rowView(state, row, locked, choose)); });
    misses.setAttribute('aria-label', state.sheet.misses + ' von 4 Fehlwürfen');
    for (var index = 0; index < 4; index += 1) { var mark = document.createElement('span'); mark.className = index < state.sheet.misses ? 'missed' : ''; mark.textContent = index < state.sheet.misses ? '×' : ''; misses.appendChild(mark); }
    el('misses-caption').textContent = state.sheet.misses + ' von 4 · je −5 Punkte'; el('your-score').textContent = state.score;
    el('sheet-owner').textContent = state.player.nick; el('sheet-owner').title = state.player.nick;
    root = el('players'); root.textContent = '';
    state.players.forEach(function (player) {
      var line = document.createElement('article'), name = document.createElement('strong'), score = document.createElement('span'), detail = document.createElement('small');
      line.className = !locked && player.nick === state.turnNick ? 'active' : ''; name.textContent = player.nick; name.title = player.nick;
      score.textContent = player.score + ' P'; detail.textContent = player.resigned ? 'Aufgegeben' : player.crosses + (player.crosses === 1 ? ' Kreuz · ' : ' Kreuze · ') + player.misses + (player.misses === 1 ? ' Fehlwurf' : ' Fehlwürfe');
      line.appendChild(name); line.appendChild(score); line.appendChild(detail); root.appendChild(line);
    });
  }
  function navigation() {
    var viewport = document.querySelector('.score-sheet-viewport'), used = false;
    function update() {
      var max = viewport.scrollWidth - viewport.clientWidth;
      el('sheet-navigation').hidden = max < 2; el('sheet-back').disabled = viewport.scrollLeft < 2; el('sheet-next').disabled = viewport.scrollLeft >= max - 2;
      if (viewport.scrollLeft > 1) { used = true; } el('sheet-scroll-hint').hidden = used;
    }
    function scroll(direction) { viewport.scrollBy({ left:direction * Math.max(220, viewport.clientWidth * .8), behavior:'smooth' }); }
    el('sheet-back').addEventListener('click', function () { scroll(-1); }); el('sheet-next').addEventListener('click', function () { scroll(1); });
    viewport.addEventListener('scroll', update); window.addEventListener('resize', update);
    if (window.ResizeObserver) { new ResizeObserver(update).observe(viewport); } update();
  }
  window.HogCrossSheet = { render:render, navigation:navigation };
}());
