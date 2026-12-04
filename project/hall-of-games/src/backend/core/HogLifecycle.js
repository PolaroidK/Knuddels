// Bindet Start, Beitritt und Herunterfahren an die HOG-Dienste.
HOG.core.createLifecycle = function (dependencies) {
  var registry = dependencies.registry, drain = dependencies.drain, header = dependencies.header, menu = dependencies.menu, greeting = dependencies.greeting, reminder = dependencies.reminder, partnerAds = dependencies.partnerAds, testMode = dependencies.testMode, profileAchievements = dependencies.profileAchievements, season = dependencies.season, delivery = dependencies.delivery, presence = dependencies.presence;
  return {
    onAppStart: function () { HOG.core.removeLegacyGlobalEntries(); if (profileAchievements) { profileAchievements.install(); } if (season) { season.install(); } if (reminder) { reminder.install(); } if (partnerAds) { partnerAds.install(); } if (delivery) { delivery.start(); } HOG.core.showHeaderForPresentUsers(function (user) { if (profileAchievements && profileAchievements.migrateHumanHistory) { profileAchievements.migrateHumanHistory(user, registry.playedGameIds(user)); } return header.showTab(user); }); KnuddelsServer.getDefaultLogger().info('HOG ' + HOG.version + ' gestartet'); },
    onUserJoined: function (user) { if (profileAchievements && profileAchievements.migrateHumanHistory) { profileAchievements.migrateHumanHistory(user, registry.playedGameIds(user)); } header.showTab(user); if (greeting) { greeting.announce(user); } },
    onUserLeft: function (user) { registry.onUserLeft(user); menu.close(user); if (HOG.core.viewSessions) { HOG.core.viewSessions.forget(user); } if (HOG.core.stateSync) { HOG.core.stateSync.forget(user.getUserId()); } },
    onShutdown: function () { if (dependencies.updater) { dependencies.updater.stop(); } if (season && season.uninstall) { season.uninstall(); } if (reminder && reminder.uninstall) { reminder.uninstall(); } if (partnerAds && partnerAds.uninstall) { partnerAds.uninstall(); } if (delivery) { delivery.stop(); } },
    onPrepareShutdown: function () { if (dependencies.updater) { dependencies.updater.stop(); } drain.start(); drain.notifyShutdown(); }
  };
};
