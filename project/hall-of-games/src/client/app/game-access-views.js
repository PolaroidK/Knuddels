// Rendert jeweils einen klar ausgewählten Verwaltungsbereich.
window.HogAccessViews = {
  render: function (root, area, state, reports, tools) {
    var node = tools.node, button = tools.button, send = tools.send;
    function card(title, detail) { var value = node('section', undefined, 'card'); value.appendChild(node('h2', title)); value.appendChild(node('p', detail)); root.appendChild(value); return value; }
    function manage() {
      var test = card('Testmodus', state.manager ? state.testMode ? 'Aktiv · Solo- und Computerpartien von MCM/AppManagern werden nicht gewertet. Echte Duelle zählen weiter.' : 'Inaktiv · Alle Partien werden regulär gewertet.' : 'Der Testmodus kann nur von Nutzern geschaltet werden, die zugleich MCM und AppManager sind.'), update, bugs, receiver = state.bugReceiver || {}, details;
      if (!state.manager) { return; }
      test.appendChild(button(state.testMode ? 'Testmodus beenden' : 'Testmodus aktivieren', function () { send('hog:access:test', { enabled: !state.testMode }); }, 'primary'));
      update = card('App aktualisieren', 'Fordert einen kontrollierten Neustart des bereitgestellten HOG-Stands an. Neue Lobbys werden gesperrt, offene Lobbys geschlossen; die öffentliche Update-Ansage wird gesendet.');
      update.appendChild(button('Aktualisierung anfordern', function () { tools.confirm('App aktualisieren?', 'Die Aktualisierung kündigt den Neustart öffentlich an und schließt offene Lobbys. Fordere sie an, wenn der neue Stand bereitsteht.', 'Aktualisierung anfordern', function () { send('hog:access:update'); }); }, 'danger'));
      bugs = card('Bugübertragung', receiver.error ? 'Verbindung zum Cloud-Bugpostfach gestört' : receiver.configured ? 'Cloud-Bugpostfach eingerichtet' : 'Cloud-Bugpostfach nicht eingerichtet'); bugs.appendChild(node('strong', reports === null ? 'Status wird geladen …' : (receiver.queued || 0) + ' ausstehende Meldungen'));
      if (receiver.error) { bugs.appendChild(node('p', receiver.error, 'field-error')); }
      details = node('details'); details.appendChild(node('summary', 'Technische Verbindungsdetails')); details.appendChild(node('p', receiver.endpoint || 'Keine Verbindung konfiguriert.')); bugs.appendChild(details);
      bugs.appendChild(button('Übertragung erneut anstoßen', function () { send('hog:access:bug-receiver-send'); }, '', !receiver.configured || !receiver.queued));
    }
    function updates() {
      var key = state.contentArea === 'butler' ? 'butler' : 'update', butler = key === 'butler', title = butler ? 'Butler-Meldung beim Neustart' : 'Öffentliche Update-Ansage', form = node('form', undefined, 'editor'), area;
      form.dataset.draft = key; form.appendChild(node('h2', title)); form.appendChild(node('p', butler ? 'Wird beim eigentlichen Neustart angezeigt.' : 'Wird vor dem Neustart öffentlich gesendet. Neue Lobbys werden gesperrt und offene Lobbys geschlossen.'));
      area = HogAccessTextEditor.field(tools, { value: butler ? state.updateButlerMessage : state.updateAnnouncement, name: 'text', label: title, min: 20, tokens: ['{Games}', '{Beitreten:Spiel-ID:Lobby-ID}', '{Newsletter}', '{Newsletter aus}', '{Bug}'] }); form.appendChild(area); form.appendChild(button(title + ' speichern', function () { send(butler ? 'hog:access:save-update-butler-message' : 'hog:access:save-update-announcement', { text: area.querySelector('textarea').value }); }, 'primary')); root.appendChild(form);
    }
    function content() {
      var choices = [['results', 'Gewinntexte'], ['greetings', 'Begrüßungen']], label = node('label', 'Bearbeitungsbereich', 'content-select'), select = node('select'), selected = state.contentArea || 'results';
      if (state.manager) { choices = choices.concat([['update', 'Öffentliche Update-Ansage'], ['butler', 'Butler-Meldung'], ['reminders', 'Channel-Hinweise'], ['newsletter', 'Newsletter'], ['access', 'Spielzugang-Texte'], ['lobby', 'Lobby-Ankündigung']]); }
      choices.forEach(function (choice) { var option = node('option', choice[1]); option.value = choice[0]; option.selected = selected === choice[0]; select.appendChild(option); });
      select.addEventListener('change', function () { state.contentArea = select.value; tools.render(); }); label.appendChild(select); root.appendChild(label);
      if (selected === 'results' || selected === 'greetings') { HogAccessTexts.render(root, state, tools); }
      else if (selected === 'update' || selected === 'butler') { if (state.updateAnnouncement === undefined) { root.appendChild(node('p', 'Texte werden geladen …', 'loading')); } else { updates(); } }
      else if (selected === 'reminders') { HogAccessReminders.render(root, state, tools); }
      else { HogAccessNewsletter.render(root, state, tools); }
    }
    root.textContent = '';
    if (area === 'games') { HogAccessGames.render(root, state, tools); }
    if (area === 'manage') { manage(); }
    if (area === 'partners') { HogAccessPartners.render(root, state, tools); }
    if (area === 'content') { content(); }
    if (area === 'season') { HogAccessSeason.render(root, state, tools); }
    if (area === 'reserve') { HogAccessReserve.render(root, state, tools); }
  }
};
