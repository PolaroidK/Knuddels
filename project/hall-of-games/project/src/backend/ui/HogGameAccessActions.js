// Führt die voneinander unabhängigen Verwaltungsaktionen nach ihrer Rechteprüfung aus.
HOG.ui.createGameAccessActions = function (tools, permissions) {
  function managerError() { return { error: 'Diese Verwaltung ist nur für AppManager verfügbar.' }; }
  function moderatorError() { return { error: 'Diese Verwaltung ist nur für Channelmoderatoren verfügbar.' }; }
  function startSeason(user, data) {
    var current = tools.season.active(), games = (data && data.games || []).filter(function (gameId, index, all) { return tools.catalog.list().some(function (entry) { return entry.id === gameId; }) && all.indexOf(gameId) === index; });
    if (!games.length) { return { error: 'Bitte wähle mindestens ein Spiel für die Saison aus.' }; }
    if (current) { return { error: 'Es läuft bereits eine Saison.' }; }
    current = tools.season.start(user, { name: data && data.name, description: data && data.description, games: games, startAt: data && data.startAt, endAt: data && data.endAt, entryFeeCents: data && data.entryFeeCents }, true);
    if (!current) { return { error: 'Start- und Endzeit müssen gültig sein und der Start muss in der Zukunft liegen.' }; }
    tools.newsletter.publish('season', { season: current.name, message: current.name + ' ist zur Anmeldung geöffnet. Saisonspiele zählen ab ' + new Date(current.startAt).toLocaleString('de-DE') + '.' });
    return { season: current, message: 'Die Saison ist zur Anmeldung geöffnet; der Newsletter wurde versendet.' };
  }
  function endSeason(user) { var current = tools.season.active(); if (!current) { return { error: 'Es läuft keine Saison.' }; } tools.season.end(user, true); tools.newsletter.publish('season', { season: current.name, message: current.name + ' wurde beendet. Die Gewinne werden nach der Saisonwertung ausgezahlt.' }); return { season: current, message: 'Die Saison wurde beendet; Gewinne und Newsletter sind veranlasst.' }; }
  function configureBugReceiver(data) { var receiver; if (!tools.delivery) { return { error: 'Das Cloud-Bugpostfach ist derzeit nicht verfügbar.' }; } receiver = tools.delivery.configure(data); if (!receiver.error) { tools.reports.list().forEach(function (report) { tools.delivery.enqueue(report); }); receiver.message = 'Cloud-Bugpostfach gespeichert. Vorhandene Meldungen werden jetzt übertragen und nach Empfang entfernt.'; } return receiver; }
  function saveGreetings(data) {
    var templates;
    if (data && data.period) {
      if (['night', 'morning', 'day', 'evening'].indexOf(data.period) < 0) { return { error: 'Bitte wähle eine gültige Tageszeit.' }; }
      templates = tools.greeting.templates(); templates[data.period] = data.templates;
      return tools.greeting.saveTemplates(templates);
    }
    return tools.greeting.saveTemplates(data && data.templates);
  }
  function action(user, type, data) {
    if (type === 'hog:access:reserve-deposit') { return permissions.reserveOwner(user) && tools.reserve ? tools.reserve.deposit(user, data && data.cents, data && data.note) : { error: 'Diese Reserveverwaltung ist ausschließlich für Polaroid freigegeben.' }; }
    if (type === 'hog:access:reserve-restore') { return permissions.reserveOwner(user) && tools.reserve ? tools.reserve.restore(user, data && data.cents, data && data.note) : { error: 'Diese Reserveverwaltung ist ausschließlich für Polaroid freigegeben.' }; }
    if (!permissions.moderator(user)) { return moderatorError(); }
    if (type === 'hog:access:set') { return tools.gameAccess.set(user, data && data.gameId, data && data.locked === true); }
    if (type === 'hog:access:test') { return permissions.manager(user) ? tools.testMode.set(user, data && data.enabled === true) : managerError(); }
    if (type === 'hog:access:save-results') { return tools.results.saveTemplates(data && data.templates); }
    if (type === 'hog:access:save-greetings') { return saveGreetings(data); }
    if (!permissions.manager(user)) { return managerError(); }
    if (type === 'hog:access:save-access-messages') { return tools.accessAnnouncements && tools.accessAnnouncements.saveTemplates ? tools.accessAnnouncements.saveTemplates(data && data.templates) : { error: 'Die Spielmeldungen sind derzeit nicht verfügbar.' }; }
    if (type === 'hog:access:save-donation-texts') { return tools.donation && tools.donation.saveTemplates ? tools.donation.saveTemplates(data && data.templates) : { error: 'Die Saisonunterstützungen sind derzeit nicht verfügbar.' }; }
    if (type === 'hog:access:update') { return tools.updater.request(user, true) || { error: 'Die Aktualisierung konnte nicht angefordert werden.' }; }
    if (type === 'hog:access:bug-receiver') { return configureBugReceiver(data); }
    if (type === 'hog:access:bug-receiver-send') { if (tools.delivery) { tools.delivery.deliver(); return tools.delivery.status().error ? { error: tools.delivery.status().error } : { message: 'Ausstehende Meldungen werden an das Cloud-Bugpostfach übertragen.' }; } return { error: 'Das Cloud-Bugpostfach ist derzeit nicht verfügbar.' }; }
    if (type === 'hog:access:save-update-announcement') { return tools.updateAnnouncement ? tools.updateAnnouncement.save(data && data.text) : { error: 'Die Update-Ansage ist derzeit nicht verfügbar.' }; }
    if (type === 'hog:access:save-update-butler-message') { return tools.updateAnnouncement && tools.updateAnnouncement.saveButler ? tools.updateAnnouncement.saveButler(data && data.text) : { error: 'Die Butler-Meldung ist derzeit nicht verfügbar.' }; }
    if (type === 'hog:access:save-lobby-announcement') { return tools.lobbyAnnouncement && tools.lobbyAnnouncement.save ? tools.lobbyAnnouncement.save(data && data.text) : { error: 'Die Lobby-Ankündigung ist derzeit nicht verfügbar.' }; }
    if (type === 'hog:access:newsletter-templates') { return tools.newsletter.saveTemplates(data && data.templates); }
    if (type === 'hog:access:newsletter-send') { return tools.newsletter.send(data); }
    if (type === 'hog:access:save-partner-ads') { return tools.partnerAds ? tools.partnerAds.saveSettings(data && data.settings) : { error: 'Partnerchannel-Werbung ist derzeit nicht verfügbar.' }; }
    if (type === 'hog:access:save-partner-channel') { return tools.partnerAds ? tools.partnerAds.saveChannel(data && data.index, data && data.channel) : { error: 'Partnerchannel-Werbung ist derzeit nicht verfügbar.' }; }
    if (type === 'hog:access:send-partner-ad') { return tools.partnerAds ? tools.partnerAds.sendNow() : { error: 'Partnerchannel-Werbung ist derzeit nicht verfügbar.' }; }
    if (type === 'hog:access:save-reminders') { return tools.reminder ? tools.reminder.save(data && data.settings) : { error: 'Channel-Hinweise sind derzeit nicht verfügbar.' }; }
    if (type === 'hog:access:send-reminder') { return tools.reminder ? tools.reminder.sendNow() : { error: 'Channel-Hinweise sind derzeit nicht verfügbar.' }; }
    if (type === 'hog:access:season-retry-payouts') { return tools.season && tools.season.retryPayouts ? tools.season.retryPayouts(data && data.number) : { error: 'Saisonauszahlungen sind derzeit nicht verfügbar.' }; }
    if (type === 'hog:access:season-end') { return endSeason(user); }
    if (type === 'hog:access:season-start') { return startSeason(user, data); }
    return { error: 'Diese Aktion ist nicht verfügbar.' };
  }
  function message(type, result) { if (result.error) { return result.error; } if (type === 'hog:access:set') { return result.title + (result.locked ? ' ist jetzt gesperrt.' : ' ist wieder freigegeben.'); } if (type === 'hog:access:test') { return result.enabled ? 'Testmodus aktiv: Solo- und Computerpartien von MCM/AppManagern werden nicht gewertet.' : 'Testmodus beendet: Alle Partien werden wieder regulär gewertet.'; } if (type === 'hog:access:update') { return result.changed === false ? 'Keine geänderten Dateien gefunden. Hall of Games läuft bereits mit dem aktuellen Stand.' : 'Aktualisierung angefordert' + (typeof result.seconds === 'number' ? '. Erwartete Wartezeit: etwa ' + result.seconds + ' Sekunden.' : '.'); } return result.message || 'Änderungen gespeichert.'; }
  return { run: action, message: message };
};
