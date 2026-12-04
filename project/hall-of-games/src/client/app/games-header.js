// Verbindet Navigation und Katalog über die bestehenden HOG-Ereignisse.
(function () {
  var page = window.Client && Client.pageData || {}, initialCatalog = page.catalog && Array.isArray(page.catalog.games) ? page.catalog : null, games = initialCatalog ? initialCatalog.games : [], favourites = initialCatalog ? initialCatalog.favourites || [] : [], view = page.catalogView === 'favourites' ? 'favourites' : 'all', catalogOpen = page.catalogOpen === true, catalogLoaded = initialCatalog !== null, requested = false, initialized = false, pending = null, sequence = 0, catalogError = false, requestTimer = null, catalogue, sizing;
  function transport(type, data) { try { return !!(window.HogClientTransport && HogClientTransport.send(type, data || {})); } catch (error) { return false; } }
  function isFavourite(game) { return favourites.indexOf(game.id) >= 0; }
  var statusTimer;
  function announce(message, error, retry) { var status = document.getElementById('catalog-status'); window.clearTimeout(statusTimer); status.textContent = message || ''; status.hidden = !message; status.classList.toggle('error', !!error); if (retry) { var button = document.createElement('button'); button.type = 'button'; button.textContent = 'Status laden'; button.addEventListener('click', function () { requestCatalog(true); }); status.appendChild(button); } else if (!error && !pending) { statusTimer = window.setTimeout(function () { status.hidden = true; }, 4000); } }
  function renderGames() { catalogue.render({ games: games, favourites: favourites, view: view, loaded: catalogLoaded, error: catalogError, pending: pending, retry: function () { requestCatalog(true); }, showAll: function () { setCatalog(true, 'all'); } }); }
  function send(type, data) {
    if (type !== 'hog:toggle-favourite') { var sent = transport(type, data); if (!sent) { announce('Die Aktion konnte nicht gesendet werden.', true, true); } return sent; }
    if (pending) { return false; }
    pending = { id: 'favourite-' + (++sequence), gameId: data.gameId, target: favourites.indexOf(data.gameId) < 0 };
    if (!transport(type, { gameId: data.gameId, requestId: pending.id })) { pending = null; announce('Der Favorit konnte nicht geändert werden. Dein bisheriger Zustand bleibt erhalten.', true, true); renderGames(); return false; }
    pending.timer = window.setTimeout(function () { announce('Noch keine Bestätigung für den Favoriten. Lade den aktuellen Status, bevor du es erneut versuchst.', true, true); }, 20000); announce('Favorit wird aktualisiert …'); renderGames(); return true;
  }
  function requestCatalog(force) {
    if (requested && !force) { return; } requested = true;
    if (!transport('hog:games:ready', pending ? { requestId: pending.id } : {})) { catalogError = !catalogLoaded; announce('Der Katalog konnte nicht geladen werden. Prüfe die Verbindung.', true, true); renderGames(); return; }
    window.clearTimeout(requestTimer); requestTimer = window.setTimeout(function () { if (!catalogLoaded) { catalogError = true; renderGames(); } announce('Die Katalogantwort steht noch aus.', true, true); }, 20000);
  }
  function updateTabs() { Array.prototype.forEach.call(document.querySelectorAll('[data-catalog-open]'), function (button) { button.setAttribute('aria-pressed', String(catalogOpen && button.dataset.catalogOpen === view)); }); }
  function setCatalog(open, nextView) {
    var changed = catalogOpen !== (open === true) || !initialized; initialized = true; catalogOpen = open === true; if (nextView) { view = nextView === 'favourites' ? 'favourites' : 'all'; }
    HogHeaderNavigation.close(false); document.getElementById('games-banner').hidden = catalogOpen; document.getElementById('games-catalog').hidden = !catalogOpen; document.getElementById('catalog-footer').hidden = !catalogOpen; document.getElementById('hide-games').hidden = !catalogOpen; updateTabs();
    if (changed) { sizing.setCatalog(catalogOpen); } if (catalogOpen) { renderGames(); requestCatalog(false); }
  }
  var favouriteMenu = HogGameFavouriteMenu.create(isFavourite, send); favouriteMenu.bind(); catalogue = HogGameCatalogView.create(send, favouriteMenu.show);
  window.HogHeaderNavigation = HogGamesNavigation.install(send); sizing = HogGamesHeaderSize.install(page.headerHeights, catalogue.update, function (message) { announce(message, true); });
  Array.prototype.forEach.call(document.querySelectorAll('[data-icon]'), function (node) { node.insertBefore(HogIcons.create(node.dataset.icon, 18), node.firstChild); });
  Array.prototype.forEach.call(document.querySelectorAll('[data-catalog-open]'), function (node) { node.addEventListener('click', function () { favouriteMenu.hide(false); setCatalog(true, node.dataset.catalogOpen); }); });
  document.getElementById('hide-games').addEventListener('click', function () { favouriteMenu.hide(false); setCatalog(false); });
  if (window.HogClientTransport) {
    HogClientTransport.listen('hog:games:catalog', function (data) {
      window.clearTimeout(requestTimer);
      if (!Array.isArray(data.games) || !Array.isArray(data.favourites)) { catalogError = true; renderGames(); announce('Die Katalogantwort konnte nicht gelesen werden.', true, true); return; }
      if (window.HogChannelTheme) { HogChannelTheme.apply(data.colours); } games = data.games; favourites = data.favourites; catalogLoaded = true; catalogError = false;
      if (pending && data.requestId === pending.id) { window.clearTimeout(pending.timer); var accepted = (favourites.indexOf(pending.gameId) >= 0) === pending.target, target = pending.target; pending = null; announce(accepted ? target ? 'Zu Favoriten hinzugefügt.' : 'Aus Favoriten entfernt.' : 'Der Favorit wurde nicht geändert.', !accepted); }
      renderGames();
    });
    HogClientTransport.listen('hog:games:view', function (data) { setCatalog(true, data && data.view); });
  }
  setCatalog(catalogOpen); if (catalogLoaded) { renderGames(); } requestCatalog(false);
}());
