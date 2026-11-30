// Gemeinsame Ergebnisdarstellung. Spielpakete behalten Inhalt, Zeitpunkt und erlaubte Folgeaktionen.
(function () {
  var scenes = [];
  function node(tag, className) { var element = document.createElement(tag); element.className = className; return element; }
  function find(board) { return scenes.filter(function (scene) { return scene.board === board; })[0]; }
  function create(options) {
    var board = options.board, scene = find(board), root, panel, actions;
    if (!board) { throw new Error('Die Ergebnisdarstellung benötigt eine Spielfläche.'); }
    if (!scene) {
      root = node('div', 'hog-board-result'); panel = node('section', 'hog-board-result-panel'); actions = node('div', 'hog-board-result-actions');
      root.setAttribute('role', 'region'); root.setAttribute('aria-label', 'Spielergebnis');
      panel.setAttribute('tabindex', '0');
      panel.appendChild(actions); root.appendChild(panel);
      if (!window.getComputedStyle || window.getComputedStyle(board).position === 'static') { board.style.position = 'relative'; }
      board.appendChild(root);
      scene = { board: board, root: root, panel: panel, actions: actions, copy: null }; scenes.push(scene);
      scene.api = {
        show: function (model) {
          var title, detail;
          if (model) {
            scene.root.setAttribute('aria-label', model.label || 'Spielergebnis');
            scene.copy.textContent = '';
            title = node('h2', 'hog-board-result-title'); title.textContent = model.title || 'Partie beendet'; scene.copy.appendChild(title);
            if (model.detail) { detail = node('p', 'hog-board-result-detail'); detail.textContent = model.detail; scene.copy.appendChild(detail); }
          }
          scene.copy.hidden = false;
        },
        hide: function () { scene.copy.hidden = true; },
        effects: root
      };
    }
    if (!scene.copy || options.content && scene.copy !== options.content) {
      if (scene.copy) { scene.copy.remove(); }
      scene.copy = options.content || node('div', '');
      if (!options.content) { scene.copy.hidden = true; scene.copy.setAttribute('role', 'status'); scene.copy.setAttribute('aria-live', 'polite'); }
      scene.copy.classList.add('hog-board-result-copy'); scene.panel.insertBefore(scene.copy, scene.actions);
    }
    (options.actions || []).forEach(function (action) { if (action && action.parentNode !== scene.actions) { scene.actions.appendChild(action); } });
    return scene.api;
  }
  function install(documentRoot) {
    Array.prototype.forEach.call(documentRoot.querySelectorAll('[data-hog-result]'), function (content) {
      var board = documentRoot.querySelector(content.getAttribute('data-hog-result')), selectors = content.getAttribute('data-hog-result-actions'), actions = [];
      if (!board) { return; }
      if (selectors) { selectors.split(',').forEach(function (selector) { var action = documentRoot.querySelector(selector.trim()); if (action) { actions.push(action); } }); }
      create({ board: board, content: content, actions: actions });
    });
  }
  window.HogBoardResult = { create: create, install: install };
}());
