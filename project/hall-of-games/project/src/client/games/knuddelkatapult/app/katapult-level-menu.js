// Levelauswahl mit maßstäblichen Vorschauen aus derselben Geometrie wie die Spielwelt.
(function () {
  function create(onClose) {
    var modal = null, observer = null, previousFocus, activeId;
    function paint(card, scores) {
      var id = card.getAttribute('data-level-id'), level = HogKatapultLevelCatalog.get(id);
      card.querySelector('small').textContent = scores[id] ? '✓ Geschafft · ' + scores[id].toLocaleString('de-DE') + ' Punkte' : id === activeId ? 'Aktuelles Level' : level.difficulty;
      card.classList.toggle('is-complete', !!scores[id]);
    }
    function refresh(scores, note) {
      if (!modal) { return; }
      modal.querySelector('.katapult-levels-panel>p').textContent = Object.keys(scores).length + ' von ' + HogKatapultLevelCatalog.list().length + ' geschafft · ' + note;
      Array.prototype.forEach.call(modal.querySelectorAll('.katapult-level-card'), function (card) { paint(card, scores); });
    }
    function dismiss(choice) {
      if (!modal) { return; }
      observer.disconnect(); modal.remove(); modal = null;
      if (previousFocus && previousFocus.isConnected) { previousFocus.focus({ preventScroll: true }); }
      onClose(choice);
    }
    function open(currentId, scores, note) {
      if (modal) { return; }
      previousFocus = document.activeElement; activeId = currentId;
      modal = document.createElement('section'); modal.className = 'hog-game-help katapult-levels';
      modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true'); modal.setAttribute('aria-labelledby', 'katapult-levels-title');
      var panel = document.createElement('article'); panel.className = 'hog-game-help-panel katapult-levels-panel';
      var header = document.createElement('header'), title = document.createElement('h2'), close = document.createElement('button');
      title.id = 'katapult-levels-title'; title.textContent = 'Level wählen'; close.type = 'button'; close.textContent = 'Schließen';
      close.onclick = function () { dismiss(null); }; header.appendChild(title); header.appendChild(close); panel.appendChild(header);
      var levels = HogKatapultLevelCatalog.list(), progress = document.createElement('p');
      progress.textContent = Object.keys(scores).length + ' von ' + levels.length + ' geschafft · ' + note; panel.appendChild(progress);
      var chapters = [], selected = HogKatapultLevelCatalog.get(currentId).chapter;
      levels.forEach(function (level) { if (chapters.indexOf(level.chapter) < 0) { chapters.push(level.chapter); } });
      var navigation = document.createElement('nav'); navigation.className = 'katapult-chapters'; navigation.setAttribute('aria-label', 'Levelabschnitte');
      var grid = document.createElement('div'); grid.className = 'katapult-level-grid'; grid.id = 'katapult-level-grid';
      observer = new ResizeObserver(function (entries) {
        entries.forEach(function (entry) {
          var scale = entry.contentRect.width / 620;
          entry.target.firstElementChild.style.transform = 'matrix(' + scale + ',0,0,' + scale + ',' + (-580 * scale) + ',' + (-55 * scale) + ')';
        });
      });
      function draw() {
        observer.disconnect(); grid.textContent = '';
        Array.prototype.forEach.call(navigation.children, function (button, index) { button.setAttribute('aria-pressed', String(chapters[index] === selected)); });
        levels.filter(function (level) { return level.chapter === selected; }).forEach(function (level) {
        var card = document.createElement('button'), preview = document.createElement('div'), world = document.createElement('div');
        card.type = 'button'; card.className = 'katapult-level-card'; card.setAttribute('aria-current', String(level.id === currentId));
        card.setAttribute('data-level-id', level.id);
        preview.className = 'katapult-level-preview'; preview.setAttribute('aria-hidden', 'true'); world.className = 'katapult-level-world';
        HogKatapultLevel.layout(level.id).bodies.forEach(function (body) {
          if (body.id === 'ground') { return; }
          var node = HogKatapultBodyView.create(body); HogKatapultBodyView.update(node, body, 0); world.appendChild(node);
        });
        preview.appendChild(world); card.appendChild(preview);
        var name = document.createElement('strong'), detail = document.createElement('span'), state = document.createElement('small');
        name.textContent = level.number + ' · ' + level.title; detail.textContent = level.targets + ' Knuddel · ' + level.throws + ' Würfe';
        card.appendChild(name); card.appendChild(detail); card.appendChild(state); paint(card, scores);
        card.onclick = function () { dismiss(level.id); }; grid.appendChild(card); observer.observe(preview);
        });
      }
      chapters.forEach(function (chapter) {
        var button = document.createElement('button'), group = levels.filter(function (level) { return level.chapter === chapter; });
        button.type = 'button'; button.textContent = group[0].number + '–' + group[group.length - 1].number + ' · ' + chapter;
        button.setAttribute('aria-controls', grid.id); button.onclick = function () { selected = chapter; draw(); };
        navigation.appendChild(button);
      });
      draw(); panel.appendChild(navigation); panel.appendChild(grid); modal.appendChild(panel);
      modal.onclick = function (event) { if (event.target === modal) { dismiss(null); } };
      modal.onkeydown = function (event) {
        if (event.key === 'Escape') { event.preventDefault(); dismiss(null); }
        if (event.key === 'Tab') {
          var buttons = panel.querySelectorAll('button'), index = Array.prototype.indexOf.call(buttons, document.activeElement);
          event.preventDefault(); buttons[(index + (event.shiftKey ? buttons.length - 1 : 1)) % buttons.length].focus();
        }
      };
      document.querySelector('[data-game-dialog-host]').appendChild(modal); close.focus();
    }
    return { open: open, refresh: refresh, isOpen: function () { return !!modal; } };
  }
  window.HogKatapultLevelMenu = { create: create };
}());
