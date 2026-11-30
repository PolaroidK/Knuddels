// Übersetzt Lobby-Ereignisse in die gemeinsame Nicklisten-Präsenz.
HOG.core.createLobbyPresence = function (service, gameId, userFor, users) {
  function user(player) { return users[player.id] || userFor(player.id); }
  return {
    sync: function (games) { if (service && games.pendingPlayerIds) { service.reconcileLobby(gameId, games.pendingPlayerIds()); } },
    lobby: function (player) { if (service) { service.lobby(player, gameId); } },
    playing: function (entry) { (entry && entry.players || []).forEach(function (player) { var current = user(player); if (service && current) { service.playing(current, gameId); } }); },
    clear: function (player) { if (service) { service.clear(player); } },
    clearPlayers: function (players) { if (service) { service.clearPlayers(players, gameId); } },
    clearOwnedLobby: function (games, player) { if (service && games.ownerPlayers) { service.clearPlayers(games.ownerPlayers(player), gameId); } },
    clearEntries: function (entries) { if (service) { (entries || []).forEach(function (entry) { service.clearPlayers(entry.players, gameId); }); } }
  };
};
