// Entfernt nur die kurzzeitig verwendeten globalen Einträge der vorigen Architektur.
HOG.core.removeLegacyGlobalEntries = function () {
  var access = KnuddelsServer.getAppAccess(), own = access.getOwnInstance();
  if (!own.isRootInstance()) { return; }
  ['hog8ball', 'hogbilliard'].forEach(function (id) {
    if (access.getGlobalAppInstance(id)) { access.unregisterGlobalApp(id); }
  });
};
