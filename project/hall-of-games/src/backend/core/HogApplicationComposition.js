// Erstellt die App-Abhaengigkeiten. Das Laden der Module liegt in HogApplicationModules.
HOG.core.createApplication = function (app) {
  var presence = HOG.core.createNicklistGamePresence(), registry = HOG.core.createGameRegistry(presence), drain = HOG.core.createHogDrain(registry), settings = HOG.core.createUserSettings(), newsletter = HOG.core.createNewsletter(settings), privateAssistant = HOG.core.createPrivateAssistant(), greeting = HOG.core.createChannelGreeting(), reminder = HOG.core.createChannelReminder(), partnerAds = HOG.core.createPartnerChannelAds(), updateAnnouncement = HOG.core.createUpdateAnnouncement(), publicMessages = HOG.core.createPublicMessageFilter(), testMode = HOG.core.createHogTestMode(), profileAchievements = HOG.core.createProfileAchievements(), prizePool = HOG.core.createSeasonPrizePool(), season = HOG.core.createSeason(null, null, null, prizePool, function (finished) { newsletter.publish('season', { season: finished.name, message: finished.name + ' ist beendet. Gewinne werden nach dem Endstand ausgezahlt.' }); }), reserve = HOG.core.createHogReserve(null, '30807197'), emergencyPayout = HOG.core.createEmergencyPayout(prizePool, reserve, null, '30807197'), donation = HOG.core.createSeasonDonation(null, prizePool), soloStats = HOG.core.createSoloStats(), delivery = HOG.core.createBugReportDelivery(), reports = HOG.core.createBugReport(null, null, delivery), announcements = HOG.core.createLobbyAnnouncement(), results = HOG.core.createGameResultAnnouncement(null, presence, profileAchievements, testMode), gameAccess = HOG.core.createGameAccess(registry), accessAnnouncements = HOG.core.createGameAccessAnnouncements(), openLobbies, lobbyFactory = HOG.core.createLobbyFactory({ isDraining: drain.isDraining, settings: settings, testMode: testMode, season: season, announcements: announcements, gameAccess: gameAccess, presence: presence, onLobbyChanged: function () { if (openLobbies) { openLobbies.refresh(); } } });
  HOG.core.installAvailableGames(registry, { lobbyFactory: lobbyFactory, settings: settings, soloStats: soloStats, testMode: testMode, results: results, presence: presence });
  newsletter.syncGames(registry.list());
  function ownPlayer(user, nick) { var requested = String(nick || '').replace(/^\s+|\s+$/g, ''); try { return requested && user && user.getNick && requested.toLowerCase() === String(user.getNick()).toLowerCase() ? { user: user, nick: user.getNick() } : null; } catch (error) { return null; } }
  function samePlayer(left, right) { try { return !!(left && right && left.getUserId && right.getUserId && String(left.getUserId()) === String(right.getUserId())); } catch (error) { return false; } }
  function rankings(user, playerNick) { var result, current, player, stats; if (!playerNick) { result = registry.leaderboards(); current = season.leaderboard(); result.playedGames = registry.playedGameIds(user); if (current) { result.season = current; } result.knuddelmorySolo = { title: 'Knuddelpärchen Solo', entries: soloStats.leaderboard('knuddelmory') }; return result; } player = ownPlayer(user, playerNick) || HOG.core.createLeaderboardPlayerLookup().find(playerNick); if (player.error) { return { player: { nick: player.nick || String(playerNick) }, playedGames: [], error: player.error }; } if (samePlayer(user, player.user)) { player.user = user; } stats = registry.playerStats(player.user); return { player: { nick: player.nick }, playerStats: stats, playedGames: Object.keys(stats) }; }
  function tell(user, text) { var bot = KnuddelsServer.getDefaultBotUser ? KnuddelsServer.getDefaultBotUser() : null; if (bot && bot.sendPrivateMessage) { bot.sendPrivateMessage(text, [user]); } }
  function joinLobby(user, params) {
    var parts = String(params || '').replace(/^\s+|\s+$/g, '').split(/\s+/), result;
    if (parts.length !== 2) { tell(user, 'Dieser Beitrittslink ist ungültig.'); return; }
    if (gameAccess.deny(user, parts[0])) { return; }
    result = registry.joinLobby(user, parts[0], parts[1]);
    if (!result) { tell(user, 'Diese Lobby ist nicht mehr verfügbar.'); return; }
    if (result.error) { tell(user, result.error); }
  }
  if (delivery.setDeliveredHandler) { delivery.setDeliveredHandler(function (report) { reports.removeDelivered(report); }); }
  function prepareUpdate() { drain.start(); updateAnnouncement.publish(); }
  var catalog = HOG.game.createGameCatalog(registry, gameAccess), favorites = HOG.game.createGameFavorites(catalog), header = HOG.ui.createGamesHeader(catalog, favorites, function (user) { tell(user, accessAnnouncements.entryUnavailableMessage()); }), menu = HOG.ui.createMenuOverlay(catalog, settings, reports, rankings, newsletter, season, donation), newsletterCommand = HOG.core.createNewsletterCommand(settings, tell, menu), newsCommand = HOG.core.createNewsCommand(tell), updater = HOG.core.createAppUpdate(prepareUpdate, updateAnnouncement, { isBusy: function () { return drain.isDraining() || drain.hasActiveGames(); } }), accessOverlay = HOG.ui.createGameAccessOverlay({ gameAccess: gameAccess, accessAnnouncements: accessAnnouncements, lobbyAnnouncement: announcements, catalog: catalog, testMode: testMode, season: season, donation: donation, reserve: reserve, results: results, greeting: greeting, reminder: reminder, partnerAds: partnerAds, updateAnnouncement: updateAnnouncement, reports: reports, delivery: delivery, newsletter: newsletter, updater: updater });
  if (delivery.setStatusHandler) { delivery.setStatusHandler(accessOverlay.refreshAll); }
  openLobbies = HOG.ui.createOpenLobbyOverview(registry, header);
  var dependencies = { updater: updater, registry: registry, drain: drain, header: header, catalog: catalog, favorites: favorites, menu: menu, accessOverlay: accessOverlay, openLobbies: openLobbies, greeting: greeting, reminder: reminder, partnerAds: partnerAds, testMode: testMode, profileAchievements: profileAchievements, season: season, delivery: delivery, presence: presence }, lifecycle = HOG.core.createLifecycle(dependencies), onEvent = HOG.core.createEventRouter(dependencies);
  gameAccess.setChangedListener(function (game, locked) { newsletter.publish('service', { message: accessAnnouncements.message(game, locked) }); HOG.core.showHeaderForPresentUsers(function (user) { return header.sendCatalog(user, user.getAppContentSession(AppViewMode.Headerbar)); }); accessOverlay.refreshAll(); });
  return { install: function () {
    app.onAppStart = lifecycle.onAppStart;
    app.onUserJoined = lifecycle.onUserJoined;
    app.onUserLeft = lifecycle.onUserLeft;
    app.onShutdown = lifecycle.onShutdown;
    app.onPrepareShutdown = lifecycle.onPrepareShutdown;
    app.onPrivateMessage = privateAssistant.reply;
    app.onEventReceived = onEvent;
    app.mayShowPublicMessage = publicMessages.mayShow;
    app.mayShowPublicActionMessage = publicMessages.mayShow;
    app.chatCommands.bug = function (user) { menu.open(user, 'bug-report'); };
    app.chatCommands.games = function (user) { header.showHub(user); };
    app.chatCommands.new = newsCommand;
    app.chatCommands.newsletter = newsletterCommand;
    app.chatCommands.hog = function (user, params) { if (!String(params || '').replace(/\s/g, '')) { accessOverlay.open(user); } else { gameAccess.command(user, params); } };
    app.chatCommands.hogpay = function (user, params) { emergencyPayout.command(user, params); };
    app.chatCommands.join = joinLobby;
    app.chatCommands.update = function (user) { updater.request(user); };
  } };
};
