// Gemeinsame Übersicht für öffentliche Partien und persönliche Einladungen.
(function () {
  var list = document.getElementById('open-lobbies-list'), empty = document.getElementById('open-lobbies-empty'), message = document.getElementById('open-lobbies-message');
  function send(type, data) { return !!(window.HogClientTransport && HogClientTransport.send(type, data || {})); }
  function detail(entry) {
    var values = [entry.playerCount + '/' + entry.maxPlayers + ' Spieler', entry.players.join(', ')];
    if (entry.variant) { values.push(entry.variant); }
    if (entry.timeout) { values.push('Zeitlimit'); }
    if (entry.private) { values.push('Privat · nur für eingeladene Personen'); }
    return values.join(' · ');
  }
  function render(data) {
    var lobbies = data && data.lobbies || [];
    list.textContent = ''; empty.hidden = lobbies.length > 0;
    lobbies.forEach(function (entry) {
      var card = document.createElement('article'), icon = HogIcons.create(entry.icon || 'game-fallback', 22), title = document.createElement('strong'), meta = document.createElement('p'), action = document.createElement('button');
      card.className = 'open-lobby-card'; title.className = 'open-lobby-title'; title.appendChild(icon); title.appendChild(document.createTextNode(entry.title + ' · ' + entry.ownerNick));
      meta.textContent = detail(entry); action.type = 'button'; action.textContent = entry.own ? 'Deine Partie' : 'Beitreten';
      action.addEventListener('click', function () { send('hog:open-lobbies:join', { gameId: entry.gameId, id: entry.id }); });
      card.appendChild(title); card.appendChild(meta); card.appendChild(action); list.appendChild(card);
    });
    message.textContent = data && data.message || '';
  }
  document.getElementById('open-lobbies-close').addEventListener('click', function () { send('hog:open-lobbies:close'); });
  if (window.HogClientTransport) { HogClientTransport.listen('hog:open-lobbies:state', function (data) { render(data || {}); }); }
  send('hog:open-lobbies:ready');
}());
