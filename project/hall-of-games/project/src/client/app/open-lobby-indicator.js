// Hält die kompakte Anzahl offener öffentlicher Lobbys im Spielekopf aktuell.
(function () {
  var button = document.getElementById('open-lobbies-button'), count = document.getElementById('open-lobbies-count');
  function send(type, data) { return !!(window.HogClientTransport && HogClientTransport.send(type, data || {})); }
  function update(data) {
    var value = Math.max(0, Number(data && data.count) || 0);
    if (!button || !count) { return; }
    count.hidden = value === 0;
    count.textContent = value > 99 ? '99+' : String(value);
    button.setAttribute('aria-label', value ? value + ' offene Lobbys' : 'Offene Lobbys');
  }
  if (!button || !count) { return; }
  button.insertBefore(HogIcons.create('open-lobbies', 18), button.firstChild);
  button.addEventListener('click', function () { send('hog:open-lobbies:open'); });
  if (window.HogClientTransport) { HogClientTransport.listen('hog:open-lobbies:count', function (data) { update(data || {}); }); }
  send('hog:open-lobbies:ready');
}());
