// Zeigt ausschließlich die eigene oder gezielt ausgewählte Partie.
(function () {
  var selections = {};
  function details(config, variantLabel, entry) {
    var list = [entry.playerCount + '/' + entry.maxPlayers + ' Spieler', entry.players.join(', ')];
    if (entry.variant) { list.push(variantLabel(entry.variant)); }
    if (entry.timeout) { list.push('Mit Timeout'); }
    if (entry.private) { list.push('Privat'); }
    return list.concat(HogLobbyOptions.describeOptions(config, entry.options, entry.variant)).join(' · ');
  }
  function render(config, games, joinId, byId, variantLabel, request, busy) {
    var list = byId('participation-content'), area = byId('lobby-participation'), nick = window.Client && Client.pageData && Client.pageData.nick;
    var selected = games.filter(function (entry) { return String(entry.id) === String(joinId); })[0] || games.filter(function (entry) { return entry.own || nick && entry.players.indexOf(nick) >= 0; })[0];
    var scroll = area.scrollTop, active = document.activeElement, focusId, focusChoice;
    if (active && list.contains(active)) { focusId = active.dataset.gameId; focusChoice = active.dataset.choice; }
    list.textContent = ''; area.hidden = !selected; byId('lobby-creation').hidden = !!selected;
    if (!selected) { return; }
    byId('participation-title').textContent = selected.own ? 'Deine Partie' : selected.players.indexOf(nick) >= 0 ? 'Du bist dabei' : 'Partie beitreten';
    Object.keys(selections).forEach(function (id) { if (!games.some(function (entry) { return String(entry.id) === id; })) { delete selections[id]; } });
    [selected].forEach(function (entry) {
      var card = document.createElement('article'), title = document.createElement('strong'), meta = document.createElement('p');
      var action = document.createElement('button'), join = document.createElement('div'), choices, saved = selections[entry.id] || {};
      var joined = !entry.own && nick && entry.players.indexOf(nick) >= 0, hint = document.createElement('p');
      selections[entry.id] = saved;
      card.className = 'lobby-game'; title.textContent = 'Spiel von ' + entry.ownerNick;
      meta.textContent = details(config, variantLabel, entry);
      action.type = 'button'; action.textContent = entry.own ? 'Partie abbrechen' : joined ? 'Du bist dabei' : 'Beitreten';
      action.className = entry.own ? 'lobby-cancel ui-danger' : 'lobby-join ui-primary';
      action.dataset.gameId = entry.id; action.dataset.choice = 'action'; join.className = 'lobby-join-options';
      choices = entry.own || joined ? {} : HogLobbyOptions.joinOptions(config, entry, join);
      function updateAction() { action.disabled = busy || joined || Object.keys(choices).some(function (id) { return choices[id].disabled || !choices[id].value; }); }
      Object.keys(choices).forEach(function (id) {
        var select = choices[id]; select.dataset.gameId = entry.id; select.dataset.choice = id;
        if (saved[id] !== undefined) {
          if (Array.prototype.some.call(select.options, function (option) { return option.value === saved[id]; })) { select.value = saved[id]; }
          else { var placeholder = document.createElement('option'); placeholder.value = ''; placeholder.textContent = 'Bitte neu wählen'; select.insertBefore(placeholder, select.firstChild); select.value = ''; }
        }
        saved[id] = select.value;
        select.disabled = busy || select.disabled;
        select.addEventListener('change', function () { saved[id] = select.value; updateAction(); });
      });
      updateAction();
      action.addEventListener('click', function () {
        if (action.disabled) { return; }
        var options = {}; Object.keys(choices).forEach(function (id) { options[id] = choices[id].value; });
        request(entry.own ? 'cancel' : 'join', entry.own ? {} : { id: entry.id, options: options });
      });
      hint.textContent = entry.own ? entry.private ? 'Deine private Partie ist nur für die eingeladene Person sichtbar.' : 'Deine Partie ist unter „Offene Lobbys“ sichtbar. Sie startet, sobald alle Plätze belegt sind.' : joined ? 'Die Partie startet, sobald alle Plätze belegt sind.' : 'Wähle deine persönlichen Optionen und bestätige den Beitritt.';
      card.appendChild(title); card.appendChild(meta); card.appendChild(hint);
      if (!entry.own && join.children.length) { card.appendChild(join); }
      card.appendChild(action); list.appendChild(card);
      if (String(entry.id) === focusId) { (focusChoice === 'action' ? action : choices[focusChoice] || action).focus({ preventScroll: true }); }
    });
    area.scrollTop = scroll;
  }
  window.HogLobbyParticipation = { render: render };
}());
