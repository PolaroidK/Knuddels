// Verwaltet den eingeschränkten Testmodus, ohne historische Wertungen zu verändern.
HOG.core.createHogTestMode = function (storage) {
  var MODE_KEY = 'hog:test-mode';
  function persistence() { return storage || (KnuddelsServer.getPersistence ? KnuddelsServer.getPersistence() : null); }
  function isEnabled() { var value = persistence(); return !!(value && value.getString && value.getString(MODE_KEY, '') === '1'); }
  function setEnabled(enabled) { var value = persistence(); if (!value || !value.setString) { return false; } value.setString(MODE_KEY, enabled ? '1' : '0'); return true; }
  function tell(user, message) {
    var bot = KnuddelsServer.getDefaultBotUser ? KnuddelsServer.getDefaultBotUser() : null;
    if (bot && bot.sendPrivateMessage) { bot.sendPrivateMessage(message, [user]); }
  }
  function privileged(user) { return !!(user && user.isChannelModerator && user.isChannelModerator() && user.isAppManager && user.isAppManager()); }
  function userFor(playerId) { try { return KnuddelsServer.getUser ? KnuddelsServer.getUser(Number(playerId)) : null; } catch (error) { return null; } }
  function excludes(game) {
    var humans;
    if (!isEnabled() || !game || (!game.solo && !(game.players || []).some(function (player) { return player && player.computer; }))) { return false; }
    humans = (game.players || []).filter(function (player) { return player && !player.computer; });
    return humans.length > 0 && humans.every(function (player) { return privileged(userFor(player.id)); });
  }
  function warnFor(user) {
    if (!isEnabled() || !privileged(user)) { return false; }
    tell(user, 'Hinweis: Der HOG-Testmodus ist noch aktiv. Diese Solo-/Computerpartie wird nicht gewertet. Echte Partien gegen andere Spieler zählen weiterhin.');
    return true;
  }
  function setFor(user, mode) {
    if (!privileged(user)) {
      if (user) { tell(user, 'Der Testmodus ist nur für Nutzer verfügbar, die zugleich Channelmoderator und AppManager sind.'); }
      return null;
    }
    mode = String(mode || '').toLowerCase().replace(/^\s+|\s+$/g, '');
    if (mode !== 'on' && mode !== 'off') { tell(user, 'Syntax: /hogtest on oder /hogtest off'); return null; }
    setEnabled(mode === 'on');
    tell(user, mode === 'on' ? 'HOG-Testmodus ist aktiv: Solo- und Computerpartien von MCM/AppManagern werden nicht gewertet.' : 'HOG-Testmodus ist beendet: Alle Partien werden wieder regulär gewertet.');
    return mode === 'on';
  }
  function set(user, enabled) {
    if (!privileged(user)) { return { error: 'Der Testmodus ist nur für Nutzer verfügbar, die zugleich Channelmoderator und AppManager sind.' }; }
    if (!setEnabled(!!enabled)) { return { error: 'Der Testmodus konnte nicht gespeichert werden.' }; }
    return { enabled: !!enabled };
  }
  return { isEnabled: isEnabled, setFor: setFor, set: set, excludes: excludes, warnFor: warnFor };
};
