// Baut ausschließlich die berechtigungsspezifische Verwaltungsansicht.
HOG.ui.createGameAccessProjection = function (tools, permissions) {
  function bootstrap(user) {
    return { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours(), moderator: permissions.moderator(user), manager: permissions.manager(user), reserveManager: permissions.reserveOwner(user), message: '' };
  }
  function update(user, message) {
    var isModerator = permissions.moderator(user), isManager = permissions.manager(user), delivery = tools.delivery;
    return { message: message || '', games: isModerator ? tools.gameAccess.overview() : [], testMode: isModerator && isManager ? tools.testMode.isEnabled() : false, reportCount: isManager ? tools.reports.list().length : 0, bugReceiver: isManager && delivery ? delivery.status() : null };
  }
  function section(user, name) {
    var isModerator = permissions.moderator(user), isManager = permissions.manager(user), season = tools.season, newsletter = tools.newsletter;
    if (name === 'results' && isModerator) { return { resultTemplates: tools.results.templates() }; }
    if (name === 'partners' && isModerator && isManager && tools.partnerAds) { return { partnerAds: tools.partnerAds.status() }; }
    if (name === 'reminders' && isManager && tools.reminder) { return { reminder: tools.reminder.status() }; }
    if (name === 'updates' && isManager && tools.updateAnnouncement) { return { updateAnnouncement: tools.updateAnnouncement.text(), updateButlerMessage: tools.updateAnnouncement.butlerText() }; }
    if (name === 'newsletter' && isManager && newsletter) { return { newsletter: { topics: newsletter.topics(), templates: newsletter.templates(), history: newsletter.history().map(function (entry) { return { title: entry.title, at: entry.at, delivered: entry.delivered }; }) }, accessMessageTemplates: tools.accessAnnouncements && tools.accessAnnouncements.templates ? tools.accessAnnouncements.templates() : [], lobbyAnnouncement: tools.lobbyAnnouncement && tools.lobbyAnnouncement.text ? tools.lobbyAnnouncement.text() : '' }; }
    if (name === 'season' && isManager && season) { return { season: season.detailsFor ? season.detailsFor(user) : null, seasonGames: tools.catalog.list(), donationTemplates: tools.donation && tools.donation.templates ? tools.donation.templates() : [] }; }
    if (name === 'reserve' && permissions.reserveOwner(user) && tools.reserve) { return { reserve: tools.reserve.status() }; }
    return null;
  }
  function greetings(user, period) { var all = permissions.moderator(user) ? tools.greeting.templates() : {}, key = ['night', 'morning', 'day', 'evening'].indexOf(period) >= 0 ? period : 'day'; return { period: key, templates: all[key] || [] }; }
  function seasonHistory(user) { return permissions.manager(user) && tools.season && tools.season.history ? tools.season.history() : []; }
  return { bootstrap: bootstrap, update: update, section: section, greetings: greetings, seasonHistory: seasonHistory };
};
