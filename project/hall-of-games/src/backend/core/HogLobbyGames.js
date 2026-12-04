// Verwaltet die offenen Spiele einer einzelnen, spielgebundenen Lobby.
HOG.core.createLobbyGames = function (config, clock) {
  var entries = {}, ownerEntries = {}, playerEntries = {}, activePlayers = {}, nextId = 1, LIFE_MS = 10 * 60 * 1000;
  function now() { return clock ? clock() : Date.now(); }
  function id(user) { return String(user.getUserId()); }
  function nick(user) { return String(user.getNick()); }
  function entryId() { return config.gameId + '-' + nextId++; }
  function value(option, selected) {
    var input = selected && selected[option.id];
    if (option.type === 'toggle') { return !!input; }
    if (option.values && option.values.indexOf(input) !== -1) { return input; }
    return option.default;
  }
  function variant(selected) { var variants = config.variants || [], fallback = variants[0] && variants[0].id; return variants.some(function (entry) { return entry.id === selected; }) ? selected : fallback || null; }
  function settings(input) {
    var result = { timeout: !input || input.timeout !== false, private: !!(input && input.private), invitedNick: input && input.invitedNick ? String(input.invitedNick).trim() : '', variant: variant(input && input.variant), options: {} };
    (config.options || []).forEach(function (option) { result.options[option.id] = value(option, input && input.options); });
    return result;
  }
  function playerOptions(input) {
    var result = {};
    (config.options || []).forEach(function (option) { if (option.perPlayer) { result[option.id] = value(option, input && input.options); } });
    return result;
  }
  function reserved(entry, selected) {
    return (config.options || []).some(function (option) {
      return option.perPlayer && entry.players.some(function (player) { return player.options && player.options[option.id] === selected[option.id]; });
    });
  }
  function playerLimit(entry) {
    var selected = Number(entry && entry.settings && entry.settings.options && entry.settings.options.playerCount);
    return selected >= config.minPlayers && selected <= config.maxPlayers ? selected : config.maxPlayers;
  }
  function visible(entry, user) {
    var invite = entry.settings.invitedNick.toLowerCase();
    return !entry.settings.private || entry.ownerId === id(user) || invite === nick(user).toLowerCase();
  }
  function expired(entry, timestamp) { return timestamp - entry.createdAt >= LIFE_MS; }
  function remove(entry) { delete entries[entry.id]; delete ownerEntries[entry.ownerId]; entry.players.forEach(function (player) { delete playerEntries[player.id]; }); }
  function compact(entry, user) {
    var selectedVariant = (config.variants || []).filter(function (item) { return item.id === entry.settings.variant; })[0];
    return { id: entry.id, ownerNick: entry.ownerNick, players: entry.players.map(function (player) { return player.nick; }), playerOptions: entry.players.map(function (player) { return player.options || {}; }), playerCount: entry.players.length, maxPlayers: playerLimit(entry), timeout: entry.settings.timeout, private: entry.settings.private, variant: entry.settings.variant, variantLabel: selectedVariant && selectedVariant.label || '', options: entry.settings.options, own: entry.ownerId === id(user) };
  }
  function expire(timestamp) {
    var changed = false;
    Object.keys(entries).forEach(function (key) { if (expired(entries[key], timestamp)) { remove(entries[key]); changed = true; } });
    return changed;
  }
  function create(user, input) {
    var playerId = id(user), selected;
    expire(now());
    if (activePlayers[playerId]) { return { error: 'Du bist bereits in einer laufenden Partie.' }; }
    if (playerEntries[playerId]) { return { error: 'Du hast für dieses Spiel bereits eine offene Partie.' }; }
    selected = settings(input);
    if (selected.private && !selected.invitedNick) { return { error: 'Bitte gib für ein privates Spiel einen Nick an.' }; }
    entries[entryId()] = { id: config.gameId + '-' + (nextId - 1), ownerId: playerId, ownerNick: nick(user), players: [{ id: playerId, nick: nick(user), options: playerOptions(input) }], settings: selected, createdAt: now() };
    ownerEntries[playerId] = config.gameId + '-' + (nextId - 1); playerEntries[playerId] = ownerEntries[playerId];
    return { entry: entries[ownerEntries[playerId]] };
  }
  function join(user, openId, input) {
    var playerId = id(user), entry, selected;
    expire(now()); entry = entries[String(openId)];
    if (!entry) { return { error: 'Dieses offene Spiel ist nicht mehr verfügbar.' }; }
    if (entry.ownerId === playerId) { return { error: 'Deinem eigenen Spiel kannst du nicht beitreten.' }; }
    if (!visible(entry, user)) { return { error: 'Dieses private Spiel ist nicht für dich freigegeben.' }; }
    if (activePlayers[playerId]) { return { error: 'Du bist bereits in einer laufenden Partie.' }; }
    if (playerEntries[playerId]) { return { error: 'Du bist bereits einem offenen Spiel beigetreten.' }; }
    if (entry.players.length >= playerLimit(entry)) { return { error: 'Dieses Spiel ist bereits voll.' }; }
    selected = playerOptions(input);
    if (reserved(entry, selected)) { return { error: 'Diese Knuddelfarbe ist für die Partie bereits reserviert.' }; }
    entry.players.push({ id: playerId, nick: nick(user), options: selected }); playerEntries[playerId] = entry.id;
    if (entry.players.length < playerLimit(entry)) { return { entry: entry }; }
    remove(entry); entry.players.forEach(function (player) { activePlayers[player.id] = true; });
    return { started: entry };
  }
  function cancel(user) {
    var entry = entries[ownerEntries[id(user)]];
    if (!entry) { return false; }
    remove(entry); return true;
  }
  function selection(user, openId) {
    var entry;
    expire(now()); entry = entries[String(openId)];
    return entry && visible(entry, user) ? compact(entry, user) : null;
  }
  function list(user) {
    expire(now());
    return Object.keys(entries).map(function (key) { return entries[key]; }).filter(function (entry) { return visible(entry, user); }).sort(function (left, right) { return left.createdAt - right.createdAt; }).slice(0, 20).map(function (entry) { return compact(entry, user); });
  }
  return { create: create, join: join, selection: selection, cancel: cancel, cancelAll: function () { var all = Object.keys(entries).map(function (key) { return entries[key]; }); all.forEach(remove); return all; }, list: list, expire: expire, pendingPlayerIds: function () { return Object.keys(playerEntries); }, ownerPlayers: function (user) { var entry = entries[ownerEntries[id(user)]]; return entry ? entry.players.slice() : []; }, onUserLeft: cancel, release: function (players) { (players || []).forEach(function (player) { delete activePlayers[String(player)]; }); }, isActive: function (playerId) { return !!activePlayers[String(playerId)]; } };
};
