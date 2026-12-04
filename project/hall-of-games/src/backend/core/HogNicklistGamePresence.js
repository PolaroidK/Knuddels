// Zeigt wartende Lobbys und laufende Partien als passende Nicklistenbilder.
HOG.core.createNicklistGamePresence = function () {
  var states = {}, watchedContents = {}, LOBBY_IMAGE = 'assets/nicklist/lobby.png', PERSISTENCE_KEY = 'hog.nicklist-game-presence';
  function id(user) { return user && user.getUserId ? String(user.getUserId()) : ''; }
  function persistence(user) { try { return user && user.getPersistence ? user.getPersistence() : null; } catch (error) { return null; } }
  function image(file) { try { return KnuddelsServer.getFullImagePath(file); } catch (error) { return ''; } }
  function gameImage(gameId) { return image('assets/nicklist/' + String(gameId) + '.png'); }
  function pathsFor(gameId, phase) {
    var result = [], game = gameImage(gameId), lobby = image(LOBBY_IMAGE);
    if (!game) { return result; }
    if (phase === 'lobby' && lobby) { result.push(lobby); }
    if (game) { result.push(game); }
    return result;
  }
  function paths(state) { return state.paths || pathsFor(state.gameId, state.phase); }
  function stored(user) { var value = persistence(user), state; if (!value || !value.getObject) { return null; } try { state = value.getObject(PERSISTENCE_KEY, null); } catch (error) { state = null; } return state && Array.isArray(state.paths) && state.paths.every(function (path) { return typeof path === 'string' && path.length > 0 && path.length <= 500; }) ? { user: user, paths: state.paths.slice(0, 2) } : null; }
  function remember(user, value) { var target = persistence(user); if (!target || !target.setObject) { return; } try { target.setObject(PERSISTENCE_KEY, { paths: value.slice(0, 2) }); } catch (error) {} }
  function remove(user, path) { try { if (user && user.removeNicklistIcon && path) { user.removeNicklistIcon(path); } } catch (error) {} }
  function add(user, path) { try { if (user && user.addNicklistIcon && path) { user.addNicklistIcon(path, 16); } } catch (error) {} }
  function watchContent(user, session) {
    var userId = id(user), content;
    try { content = session && session.getAppContent ? session.getAppContent() : null; } catch (error) { content = null; }
    if (!userId || !content || !content.addCloseListener || watchedContents[userId] === content) { return false; }
    watchedContents[userId] = content;
    try {
      content.addCloseListener(function (closedUser, closedContent, replacing) {
        var closedId = id(closedUser);
        if (watchedContents[closedId] !== closedContent) { return; }
        delete watchedContents[closedId];
        if (!replacing) { clear(closedUser); }
      });
      return true;
    } catch (error) { delete watchedContents[userId]; return false; }
  }
  function update(user, gameId, phase) {
    var userId = id(user), previous = states[userId] || stored(user), next, oldPaths, newPaths;
    if (!userId) { return false; }
    newPaths = pathsFor(gameId, phase);
    if (!newPaths.length) { return false; }
    next = { user: user, gameId: String(gameId), phase: phase, paths: newPaths };
    oldPaths = previous ? paths(previous) : [];
    oldPaths.forEach(function (path) { if (newPaths.indexOf(path) === -1) { remove(previous.user, path); } });
    newPaths.forEach(function (path) { if (oldPaths.indexOf(path) === -1) { add(user, path); } });
    states[userId] = next; remember(user, newPaths); return true;
  }
  function clear(user) {
    var userId = id(user), previous = states[userId] || stored(user);
    if (!previous) { return false; }
    paths(previous).forEach(function (path) { remove(previous.user, path); });
    delete states[userId]; delete watchedContents[userId]; remember(user, []); return true;
  }
  function clearPlayers(players, gameId) {
    (players || []).forEach(function (entry) {
      var userId = String(entry && entry.id !== undefined ? entry.id : entry), state = states[userId];
      if (state && (!gameId || state.gameId === String(gameId))) { clear(state.user); }
    });
  }
  return {
    lobby: function (user, gameId) { return update(user, gameId, 'lobby'); },
    playing: function (user, gameId, session) { var updated = update(user, gameId, 'playing'); if (updated) { watchContent(user, session); } return updated; },
    clear: clear,
    clearPlayers: clearPlayers,
    reconcileLobby: function (gameId, playerIds) {
      var active = (playerIds || []).map(String);
      Object.keys(states).forEach(function (userId) { var state = states[userId]; if (state.gameId === String(gameId) && state.phase === 'lobby' && active.indexOf(userId) === -1) { clear(state.user); } });
    }
  };
};
