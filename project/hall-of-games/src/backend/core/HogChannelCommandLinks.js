// Wandelt bewusst gesetzte HOG-Platzhalter in anklickbare öffentliche Befehle um.
HOG.core.linkChannelCommands = function (text) {
  var tokens = { '{Games}': '°>Games|/games<°', '{Newsletter}': '°>Newsletter|/newsletter<°', '{Newsletter aus}': '°>Newsletter aus|/newsletter aus<°', '{Bug}': '°>Bug melden|/bug<°' };
  function plain(value) {
    Object.keys(tokens).forEach(function (token) { value = value.split(token).join(tokens[token]); });
    return value.replace(/\{Beitreten:([a-z0-9_-]+):([a-z0-9_-]+)\}/gi, function (token, gameId, lobbyId) { return '°>Beitreten|/join ' + gameId + ' ' + lobbyId + '<°'; }).replace(/\{([^{}|]+)\|(\/[^{}|]+)\}/g, function (token, label, command) { return '°>' + label + '|' + command + '<°'; });
  }
  return String(text || '').split(/(°>[^<]*<°)/).map(function (part) { return /^°>[^<]*<$/.test(part) ? part : plain(part); }).join('');
};
