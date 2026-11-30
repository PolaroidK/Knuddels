// Erfasst die MCM-Auswahl für eine neue Saison und sendet nur die Konfiguration.
(function () {
  var data = window.Client && Client.pageData || {};
  function byId(id) { return document.getElementById(id); }
  function close() { if (window.HogClientTransport) { HogClientTransport.send('hog:season:close', {}); } }
  function games() {
    return Array.prototype.slice.call(document.querySelectorAll('input[name="season-game"]:checked')).map(function (input) { return input.value; });
  }
  function renderGames() {
    var root = byId('season-games');
    (data.games || []).forEach(function (game) {
      var label = document.createElement('label'), input = document.createElement('input'), copy = document.createElement('span');
      input.type = 'checkbox'; input.name = 'season-game'; input.value = game.id; input.checked = true; copy.textContent = game.title || game.id;
      label.appendChild(input); label.appendChild(copy); root.appendChild(label);
    });
  }
  function start() {
    var selected = games(), payload, error = byId('season-error');
    if (!selected.length) { error.textContent = 'Bitte wähle mindestens ein Spiel aus.'; error.hidden = false; return; }
    payload = { name: byId('season-name').value, description: byId('season-description').value, games: selected };
    if (JSON.stringify(payload).length > 9000) { error.textContent = 'Die Angaben sind zu lang.'; error.hidden = false; return; }
    if (window.HogClientTransport) { HogClientTransport.send('hog:season:start', payload); }
  }
  renderGames(); byId('season-close').addEventListener('click', close); byId('season-cancel').addEventListener('click', close); byId('season-start').addEventListener('click', start);
}());
