// Rendert ausschließlich Figuren und lesbare Ereignisse auf dem unveränderten Brett-PNG.
(function () {
  var eventFields = { 5: 'Gans', 6: 'Brücke', 9: 'Gans', 14: 'Gans', 18: 'Gans', 19: 'Herberge', 23: 'Gans', 27: 'Gans', 31: 'Brunnen', 32: 'Gans', 36: 'Gans', 41: 'Gans', 42: 'Labyrinth', 45: 'Gans', 50: 'Gans', 52: 'Gefängnis', 54: 'Gans', 58: 'Tod', 59: 'Gans', 63: 'Ziel' };
  function node(name, className) { var item = document.createElement(name); item.className = className || ''; return item; }
  function action(event) { return ({ goose: ['Gans!', 'Dieselbe Augenzahl noch einmal vorwärts.'], bridge: ['Brücke', 'Weiter zu Feld 12 – eine Runde aussetzen.'], inn: ['Herberge', 'Eine Runde aussetzen.'], well: ['Brunnen', 'Warte hier auf deine Ablösung.'], prison: ['Gefängnis', 'Warte hier auf deine Ablösung.'], maze: ['Labyrinth', 'Zurück auf Feld 30.'], death: ['Tod', 'Zurück auf Feld 1.'], firstNine: ['Glückswurf!', 'Die erste Neun bringt dich direkt weiter.'], release: ['Befreit!', 'Der wartende Knuddel ist wieder unterwegs.'], collision: ['Platztausch!', 'Die Knuddel tauschen ihre Felder.'] })[event.type] || null; }
  function path(value) { var source = '../../assets/' + value; return window.HogAssetUrl ? HogAssetUrl(source) : source; }
  function picture(colour) { return path('figures/full/knuddel-' + colour + '.png'); }
  function field(position) { return position ? 'Feld ' + position + (eventFields[position] ? ' · ' + eventFields[position] : '') : 'Am Start'; }
  function place(token, target) { token.style.left = target.x + '%'; token.style.top = target.y + '%'; }
  function tokenPoint(position, index, count) {
    var at = window.HogGansMotion.point(position), offset = eventFields[position] && count === 1 ? { x: -1.25, y: 1.25 } : { x: 0, y: 0 }, angle = count > 1 ? index * Math.PI * 2 / count : 0;
    return { x: at.x + offset.x + Math.cos(angle) * (count > 1 ? 1.15 : 0), y: at.y + offset.y + Math.sin(angle) * (count > 1 ? 1.15 : 0) };
  }
  function point(position) { return tokenPoint(position, 0, 1); }
  function destination(state, event) {
    var group = state.players.filter(function (player) { return player.id === event.player || player.position === event.to; });
    var index = group.map(function (player) { return player.id; }).indexOf(event.player);
    return tokenPoint(event.to, index, group.length);
  }
  function render(root, state) {
    var groups = {}; root.textContent = '';
    state.players.forEach(function (player) { (groups[player.position] = groups[player.position] || []).push(player); });
    Object.keys(groups).forEach(function (position) { groups[position].forEach(function (player, index, list) {
      var token = node('img', 'token' + (player.active ? '' : ' resigned'));
      token.src = picture(player.colour); token.alt = player.nick + ', ' + field(player.position); token.dataset.playerId = player.id;
      token.classList.toggle('event-token', !!eventFields[position]); place(token, tokenPoint(player.position, index, list.length)); root.appendChild(token);
    }); });
  }
  function panel(root, event) {
    var copy = action(event), section, title, text; if (!copy) { return null; }
    section = node('section', 'field-action'); section.setAttribute('role', 'status'); title = node('b'); text = node('span');
    title.textContent = copy[0]; text.textContent = copy[1]; section.appendChild(title); section.appendChild(text);
    var scene = root.closest && root.closest('#board-scene'); (scene || root).appendChild(section); return section;
  }
  function announce(root, event, done) { window.HogGansAnimation.announce(root, event, done); }
  window.HogGansBoard = { render: render, animate: function (root, state, event, done) { window.HogGansAnimation.move(root, state, event, done); }, announce: announce,
    panel: panel, place: place, point: point, destination: destination, picture: picture, field: field, isAction: function (event) { return !!action(event); } };
}());
