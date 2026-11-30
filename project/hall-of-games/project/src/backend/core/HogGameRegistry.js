// Registry aller Spiele: Routing und Lebenszyklus ohne fachliche Spielregeln.
HOG.core.createGameRegistry = function (presence) {
  var games = [], gameStats;
  function matching(type) { return games.filter(function (game) { return (game.eventPrefixes || []).some(function (prefix) { return type.indexOf(prefix) === 0; }); })[0]; }
  function gameById(gameId) { return games.filter(function (game) { return game.id === gameId; })[0]; }
  function statsFor(user, gameId) { try { gameStats = gameStats || (HOG.core.createGameStats && HOG.core.createGameStats()); return gameStats && gameStats.forUser ? gameStats.forUser(user, gameId) : null; } catch (error) { return null; } }
  return {
    register: function (game) { games.push(game); return game; },
    onEventReceived: function (user, type, data, session) {
      var game = matching(type), lobbyEvent, owner; if (!game) { return false; }
      lobbyEvent = type.indexOf('hog:lobby:') === 0;
      if (!lobbyEvent && HOG.core.viewSessions && HOG.core.viewSessions.manages(game.id)) {
        owner = HOG.core.viewSessions.ownerForGame(user, game.id, session, type); if (!owner) { return false; }
        HOG.core.viewSessions.run(user, owner, session, /:replay$/.test(type), function () { game.onEventReceived(user, type, data, session); });
      } else { game.onEventReceived(user, type, data, session); }
      if (presence && !lobbyEvent) { if (/(?:resign|replay|close(?:-|:|$))/.test(type)) { presence.clear(user); } else { presence.playing(user, game.id, session); } }
      return true;
    },
    list: function () { return games.filter(function (game) { return game.catalog; }).map(function (game) { return game.catalog; }); },
    has: function (gameId) { return !!gameById(gameId); },
    closeGame: function (user, gameId, session) {
      var game = gameById(gameId), view = session || (user.getAppContentSession ? user.getAppContentSession(AppViewMode.Popup) : null);
      if (!game) { return false; }
      if (HOG.core.viewSessions && HOG.core.viewSessions.manages(gameId) && !HOG.core.viewSessions.ownerForGame(user, gameId, view)) { return false; }
      game.onUserLeft(user);
      if (view && view.remove) { view.remove(); }
      if (presence) { presence.clear(user); }
      return true;
    },
    open: function (user, gameId) { var game = gameById(gameId); if (HOG.core.viewSessions && !HOG.core.viewSessions.canOpenGame(user, gameId)) { return null; } return game && game.open ? game.open(user) : game && game.lobby && game.lobby.open ? game.lobby.open(user) : null; },
    joinLobby: function (user, gameId, lobbyId) { var game = gameById(gameId), lobby = game && game.lobby; if (HOG.core.viewSessions && !HOG.core.viewSessions.canOpenGame(user, gameId)) { return null; } return lobby && lobby.joinFromLink ? lobby.joinFromLink(user, lobbyId) : null; },
    openLobbies: function (user) {
      return games.reduce(function (all, game) {
        var lobby = game.lobby, catalog = game.catalog || {};
        if (!lobby || !lobby.getOpenGames) { return all; }
        return all.concat(lobby.getOpenGames(user).map(function (entry) {
          return { id: entry.id, gameId: game.id, title: catalog.catalogTitle || catalog.title || game.id, icon: catalog.icon || 'game-fallback', ownerNick: entry.ownerNick, players: entry.players, playerCount: entry.playerCount, maxPlayers: entry.maxPlayers, timeout: entry.timeout, private: entry.private === true, variant: entry.variantLabel || entry.variant, own: entry.own };
        }));
      }, []).slice(0, 40);
    },
    leaderboards: function () { var rankings = {}; games.forEach(function (game) { if (game.lobby && game.lobby.leaderboard) { rankings[game.id] = game.lobby.leaderboard(); } }); return rankings; },
    playerStats: function (user) { return games.reduce(function (result, game) { var stats = statsFor(user, game.id); if (stats && Number(stats.humanGames) > 0) { result[game.id] = stats; } return result; }, {}); },
    playedGameIds: function (user) { return games.filter(function (game) { var stats = statsFor(user, game.id); return stats && Number(stats.humanGames) > 0; }).map(function (game) { return game.id; }); },
    closeLobbies: function (user, keepSession) { games.forEach(function (game) { if (game.lobby && game.lobby.close) { game.lobby.close(user, keepSession); } }); },
    onUserLeft: function (user) { games.forEach(function (game) { game.onUserLeft(user); }); if (presence) { presence.clear(user); } },
    beginDrain: function () { games.forEach(function (game) { if (game.drain) { game.drain(); } }); },
    activeGameCount: function () { return games.reduce(function (count, game) { return count + (game.activeGameCount ? game.activeGameCount() : 0); }, 0); },
    hasActiveGames: function () { return this.activeGameCount() > 0; },
    notifyShutdown: function () { games.forEach(function (game) { if (game.notifyShutdown) { game.notifyShutdown(); } }); }
  };
};
HOG.core.finishLobbyGame = function (lobby, game) {
  var winner = game.winner, loser = winner && game.players[0].id === winner ? game.players[1].id : game.players[0].id;
  lobby.recordResult(winner || game.players[0].id, winner ? loser : game.players[1].id, !winner, game);
  lobby.releasePlayers(game.players.map(function (player) { return player.id; }));
};
