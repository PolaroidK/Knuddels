// Rendert ausschließlich bewegliche Originalfiguren auf dem vollständig gerenderten Brett.
(function () {
  function picture(colour) { var path = '../../assets/figures/full/knuddel-' + colour + '.png'; return window.HogAssetUrl ? HogAssetUrl(path) : path; }
  function field(position) { var route = HogLeiterGeometry.route(position); return position ? 'Feld ' + position + (route ? ' · ' + (route.type === 'ladder' ? 'Leiter nach ' : 'Schlange nach ') + route.to : position === 100 ? ' · Ziel' : '') : 'Am Start'; }
  function place(token, point) { token.style.left = point.x + '%'; token.style.top = point.y + '%'; }
  function tokenPoint(position, index, count) { var point = HogLeiterGeometry.point(position), angle = count > 1 ? index * Math.PI * 2 / count : 0; return { x: point.x + Math.cos(angle) * (count > 1 ? 1.25 : 0), y: point.y + Math.sin(angle) * (count > 1 ? 1.25 : 0) }; }
  function destination(state, event) { var group = state.players.filter(function (player) { return player.id === event.player || player.position === event.to; }); return tokenPoint(event.to, group.map(function (player) { return player.id; }).indexOf(event.player), group.length); }
  function render(root, state) {
    var groups = {}; root.textContent = '';
    state.players.forEach(function (player) { (groups[player.position] = groups[player.position] || []).push(player); });
    Object.keys(groups).forEach(function (position) { groups[position].forEach(function (player, index, list) {
      var token = document.createElement('img'); token.className = 'token' + (player.active ? '' : ' resigned'); token.src = picture(player.colour);
      token.alt = player.nick + ', ' + field(player.position); token.dataset.playerId = player.id; place(token, tokenPoint(player.position, index, list.length)); root.appendChild(token);
    }); });
  }
  function panel(root, event) {
    var section, title, detail, scene = root.closest && root.closest('#board-scene');
    if (['ladder', 'chute', 'overshoot'].indexOf(event.type) < 0) { return null; }
    section = document.createElement('section'); section.className = 'field-action'; section.setAttribute('role', 'status'); title = document.createElement('b'); detail = document.createElement('span');
    title.textContent = event.type === 'overshoot' ? 'Die 100 muss genau passen' : event.type === 'ladder' ? 'Die Leiter hinauf' : 'Die Schlange hinab';
    detail.textContent = event.type === 'overshoot' ? 'Die Figur bleibt auf Feld ' + event.from + '.' : 'Feld ' + event.from + ' → ' + event.to;
    section.appendChild(title); section.appendChild(detail); (scene || root).appendChild(section); return section;
  }
  window.HogLeiterBoard = { render: render, animate: function (root, state, event, done) { HogLeiterAnimation.move(root, state, event, done); },
    announce: function (root, event, done) { HogLeiterAnimation.announce(root, event, done); }, picture: picture, field: field, place: place, destination: destination, panel: panel };
}());
