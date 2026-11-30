// Katalogkarten verwenden bestehende Motive und eine unabhängige Favoritenaktion.
(function () {
  function addGame(grid, game, send, showFavouriteMenu, isFavourite, busy) {
    var card = document.createElement('article'), open = document.createElement('button'), visual = game.id === 'knuffeln' ? HogKnuffelnCatalogArt.create() : game.image ? document.createElement('img') : document.createElement('i'), title = document.createElement('strong'), favourite = document.createElement('button'), gameTitle = game.catalogTitle || game.title;
    card.className = 'game-card'; card.setAttribute('data-game-id', game.id); open.className = 'game-open'; open.type = 'button';
    if (game.id !== 'knuffeln' && game.image) { visual.className = 'game-art'; visual.src = /[?&]v=/.test(game.image) ? game.image : window.HogAssetUrl ? HogAssetUrl(game.image) : game.image; visual.alt = ''; }
    if (visual.tagName.toLowerCase() === 'img') { visual.addEventListener('error', function () { var fallback = document.createElement('span'); fallback.className = 'game-art-error'; fallback.appendChild(HogIcons.create(game.icon || 'game-fallback', 28)); fallback.setAttribute('aria-label', 'Spielmotiv konnte nicht geladen werden'); visual.replaceWith(fallback); }); }
    else if (game.id !== 'knuffeln') { visual.appendChild(HogIcons.create(game.icon || 'game-fallback', 28)); }
    title.className = 'game-title'; title.textContent = gameTitle; open.title = gameTitle + ' öffnen'; open.setAttribute('aria-label', gameTitle + ' öffnen'); open.appendChild(visual); open.appendChild(title); card.appendChild(open);
    favourite.type = 'button'; favourite.className = 'game-favourite'; favourite.textContent = isFavourite ? '★' : '☆'; favourite.disabled = !!busy; favourite.setAttribute('aria-pressed', String(!!isFavourite)); favourite.setAttribute('aria-label', gameTitle + (isFavourite ? ' aus Favoriten entfernen' : ' zu Favoriten hinzufügen')); favourite.title = isFavourite ? 'Aus Favoriten entfernen' : 'Zu Favoriten hinzufügen';
    favourite.addEventListener('click', function (event) { if (event.stopPropagation) { event.stopPropagation(); } if (!favourite.disabled) { favourite.disabled = true; if (send('hog:toggle-favourite', { gameId: game.id }) === false) { favourite.disabled = false; } } }); card.appendChild(favourite);
    open.addEventListener('click', function () { send('hog:open-game', { gameId: game.id }); });
    open.addEventListener('contextmenu', function (event) { event.preventDefault(); showFavouriteMenu(game, event); });
    open.addEventListener('keydown', function (event) { if (event.key === 'ContextMenu' || event.shiftKey && event.key === 'F10') { var box = open.getBoundingClientRect(); event.preventDefault(); showFavouriteMenu(game, { clientX: box.left, clientY: box.bottom, currentTarget: open }); } });
    grid.appendChild(card);
  }
  function addFallbackGame(grid, game, send) { var card = document.createElement('article'), open = document.createElement('button'); card.className = 'game-card'; card.setAttribute('data-game-id', game.id); open.className = 'game-open'; open.type = 'button'; open.textContent = game.title || 'Spiel öffnen'; open.addEventListener('click', function () { send('hog:open-game', { gameId: game.id }); }); card.appendChild(open); grid.appendChild(card); }
  window.HogGameCatalogCards = { addGame: addGame, addFallbackGame: addFallbackGame };
}());
