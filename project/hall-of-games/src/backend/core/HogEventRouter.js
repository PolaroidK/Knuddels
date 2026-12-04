// Leitet Client-Ereignisse an Katalog, Menü oder das zuständige Spielpaket weiter.
HOG.core.createEventRouter = function (dependencies) {
  var registry = dependencies.registry, header = dependencies.header, catalog = dependencies.catalog, favorites = dependencies.favorites, menu = dependencies.menu, accessOverlay = dependencies.accessOverlay, openLobbies = dependencies.openLobbies;
  function showCatalog(user, session, view) { if (header.isHubSession(session)) { header.switchView(session, view); } else { header.showHub(user, view); } }
  return function (user, type, data, session) {
    var opened;
    if (type === 'hog:channel:keepalive') { header.keepAlive(user, session, data); return; }
    if (type === 'hog:state-sync') { if (HOG.core.stateSync) { HOG.core.stateSync.recover(user, data, session); } return; }
    if (type === 'hog:show-games') { showCatalog(user, session, 'all'); return; }
    if (type === 'hog:show-favourites') { showCatalog(user, session, 'favourites'); return; }
    if (type === 'hog:games:switch') { header.switchView(session, data && data.view); return; }
    if (type === 'hog:hide-games') { header.showTab(user); return; }
    if (type === 'hog:games:ready') { header.sendCatalog(user, session, data && data.requestId); return; }
    if (type.indexOf('hog:open-lobbies:') === 0 && openLobbies) { openLobbies.onEventReceived(user, type, data, session); return; }
    if (type === 'hog:toggle-favourite') { favorites.toggle(user, data && data.gameId); header.sendCatalog(user, session, data && data.requestId); return; }
    if (type === 'hog:open-game') { opened = catalog.open(user, data && data.gameId); if (opened) { registry.closeLobbies(user, opened); } return; }
    if (type === 'hog:close-game') { registry.closeGame(user, data && data.gameId, session); return; }
    if (type.indexOf('hog:access:') === 0 && accessOverlay) { accessOverlay.onEventReceived(user, type, data, session); return; }
    if (type.indexOf('hog:menu:') === 0) { if (type === 'hog:menu:open') { opened = menu.open(user, data && data.area); if (opened) { registry.closeLobbies(user, opened); } } else { menu.onEventReceived(user, type, data, session); } return; }
    registry.onEventReceived(user, type, data, session);
  };
};
