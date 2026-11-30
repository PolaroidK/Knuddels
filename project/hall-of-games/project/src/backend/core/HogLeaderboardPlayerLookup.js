// Löst einen Nicknamen für die öffentliche Bestenlistenansicht sicher in einen zugreifbaren Nutzer auf.
HOG.core.createLeaderboardPlayerLookup = function (userAccess) {
  function access() { try { return userAccess || (KnuddelsServer.getUserAccess && KnuddelsServer.getUserAccess()); } catch (error) { return null; } }
  function server() { try { return KnuddelsServer; } catch (error) { return null; } }
  function call(owner, method, value) { try { return owner && owner[method] ? owner[method](value) : null; } catch (error) { return null; } }
  function find(nick) {
    var requested = String(nick || '').replace(/^\s+|\s+$/g, ''), source = access(), api = server(), userId, player, exists, accessible, canonicalNick;
    if (!requested) { return { error: 'Gib einen Nicknamen ein.' }; }
    if (!source && !api) { return { nick: requested, error: 'Spieler können gerade nicht gesucht werden.' }; }
    exists = call(source, 'exists', requested) || call(api, 'userExists', requested);
    if (!exists) { return { nick: requested, error: 'Dieser Nickname ist nicht bekannt.' }; }
    userId = call(source, 'getUserId', requested) || call(api, 'getUserId', requested);
    if (!Number(userId)) { return { nick: requested, error: 'Die Erfolge dieses Spielers sind gerade nicht verfügbar.' }; }
    accessible = source && source.mayAccess ? call(source, 'mayAccess', userId) : null;
    if (!accessible && api && api.canAccessUser) { accessible = call(api, 'canAccessUser', userId); }
    if (accessible === false || !accessible) { return { nick: requested, error: 'Die Erfolge dieses Spielers sind nicht verfügbar.' }; }
    player = call(source, 'getUserById', userId) || call(api, 'getUser', userId);
    if (!player || !player.getNick) { return { nick: requested, error: 'Die Erfolge dieses Spielers sind nicht verfügbar.' }; }
    canonicalNick = call(source, 'getNick', userId) || call(api, 'getNickCorrectCase', userId) || player.getNick();
    return { user: player, nick: String(canonicalNick || requested) };
  }
  return { find: find };
};
