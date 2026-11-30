// Projiziert und sendet den flüchtigen Zustand einer einzelnen Spiellobby.
HOG.core.createLobbyStatePublisher = function (config, tools, games, stats, sessions, users, prefix) {
  var rankingCache, rankingExpires = 0, rankingCacheMs = 60000, joinTargets = {};
  function now() { return tools.now ? tools.now() : Date.now(); }
  function locked() { return !!(tools.gameAccess && tools.gameAccess.isLocked(config.gameId)); }
  function ranking() { if (!rankingCache || now() >= rankingExpires) { rankingCache = stats.leaderboard(config.gameId); rankingExpires = now() + rankingCacheMs; } return rankingCache; }
  function payload(user, message, details) { var result = { games: locked() ? [] : games.list(user), message: message || '' }, key = String(user.getUserId()); if (joinTargets[key] && !result.games.some(function (entry) { return entry.id === joinTargets[key]; })) { delete joinTargets[key]; } result.joinId = joinTargets[key] || ''; if (details) { result.stats = stats.forUser(user, config.gameId); result.ranking = ranking(); } return result; }
  function send(session, type, data) { if (session && session.sendEvent && JSON.stringify(data).length <= 9000) { try { session.sendEvent(type, data); return true; } catch (error) { return false; } } return false; }
  function tell(user, session, message, details, joinId) { if (joinId) { joinTargets[String(user.getUserId())] = joinId; } return send(session, prefix + 'state', payload(user, message, details)); }
  function refresh(message) { HOG.core.publishSessionState(Object.keys(sessions).map(function (userId) { return { id: userId }; }), [sessions, users], prefix + 'state', function (entry) { return payload(users[entry.id], message, false); }); if (tools.onLobbyChanged) { tools.onLobbyChanged(); } }
  function respond(session, requestId, error) { if (typeof requestId === 'string' && requestId.length <= 80) { send(session, prefix + 'result', { requestId: requestId, ok: !error, message: error || '' }); } }
  function reject(user, session, data, message) { tell(user, session, message, true); respond(session, data && data.requestId, message); return true; }
  return { locked: locked, lockedMessage: function () { return 'Dieses Spiel ist derzeit leider gesperrt.'; }, ranking: ranking, invalidateRanking: function () { rankingCache = null; }, clearJoin: function (user) { delete joinTargets[String(user.getUserId())]; }, tell: tell, refresh: refresh, respond: respond, reject: reject };
};
