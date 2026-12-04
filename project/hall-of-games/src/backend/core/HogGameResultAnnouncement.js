// Meldet abgeschlossene Mehrspielerpartien einheitlich über den Channel-Bot.
HOG.core.createGameResultAnnouncement = function (storage, presence, achievements, testMode) {
  var KEY = 'hog:result-announcement-templates', DEFAULT_TEMPLATES = [
    '🏆 _{{game}}_: {{winner}} gewinnt{{score}}!',
    '🎉 _{{game}}_: {{winner}} holt sich den Sieg{{score}}!',
    '🌟 _{{game}}_: Sieg für {{winner}}{{score}}!'
  ];
  function persistence() { return storage || (KnuddelsServer.getPersistence ? KnuddelsServer.getPersistence() : null); }
  function valid(templates) { return Array.isArray(templates) && templates.length >= 1 && templates.length <= 12 && templates.every(function (entry) { return typeof entry === 'string' && entry.length >= 18 && entry.length <= 260 && entry.indexOf('{{game}}') >= 0 && entry.indexOf('{{winner}}') >= 0 && entry.indexOf('{{score}}') >= 0; }); }
  function current() {
    var value = persistence(), stored, parsed;
    if (!value || !value.getString) { return DEFAULT_TEMPLATES.slice(); }
    stored = value.getString(KEY, ''); try { parsed = JSON.parse(stored); } catch (error) { parsed = null; }
    return valid(parsed) ? parsed.slice() : DEFAULT_TEMPLATES.slice();
  }
  function player(game, id) { return game && game.players && game.players.filter(function (entry) { return entry.id === id; })[0]; }
  function score(game, winner) {
    var ranked = game.ranking && game.ranking.filter(function (entry) { return entry.id === winner.id; })[0];
    if (ranked && typeof ranked.total === 'number') { return ranked.total; }
    if (typeof winner.score === 'number') { return winner.score; }
    if (game.result && game.result.values && typeof game.result.values[winner.id] === 'number') { return game.result.values[winner.id]; }
    return null;
  }
  function winningPlayer(game) {
    var ranking = (game && game.ranking || []).filter(function (entry) { var participant = player(game, entry.id); return !entry.resigned && !(participant && participant.resigned); }), first = ranking[0], second = ranking[1];
    if (game && game.winner) { var winner = player(game, game.winner); return winner && !winner.resigned ? winner : null; }
    if (first && (!second || first.total > second.total)) { return player(game, first.id); }
    return null;
  }
  function points(value) { return value === 1 ? ' Punkt' : ' Punkten'; }
  function templateFor(key) { var templates = current(); return templates[String(key || '').split('').reduce(function (sum, character) { return sum + character.charCodeAt(0); }, 0) % templates.length]; }
  function scoreText(value) { return value === null ? '' : ' mit _' + String(value).replace('.', ',') + points(value) + '_'; }
  function text(template, game, winner, value) { return template.replace(/\{\{game\}\}/g, game).replace(/\{\{winner\}\}/g, winner).replace(/\{\{score\}\}/g, scoreText(value)); }
  function profile(entry) {
    var access, user;
    try {
      access = KnuddelsServer.getUserAccess && KnuddelsServer.getUserAccess();
      user = access && access.getUserById && (!access.mayAccess || access.mayAccess(entry.id)) ? access.getUserById(entry.id) : null;
    } catch (error) { user = null; }
    return user && user.getProfileLink ? user.getProfileLink(user.getNick()) : entry.nick;
  }
  function gameId(gameInfo) {
    var ids = { '4-Knuddel-Gewinnt': 'four-knuddel', Billard: 'billiard', '9-Ball': 'billiard', Snooker: 'billiard', Speedball: 'billiard', 'Knuddelversi': 'reversi', Knuddelpärchen: 'knuddelmory', Knuddelmory: 'knuddelmory', Knuddelcode: 'knuddelcode', 'Knuddelkästchen': 'knuddelkaestchen', Knuddelminen: 'knuddelminen', 'Knuddelmühle': 'knuddelmuehle', 'Knuddel-Dame': 'dame', Knuno: 'knuno', Knuffeln: 'knuffeln', Knack: 'knack', 'Knuddel ärgere dich nicht': 'knuddel-aergere-dich-nicht', 'Knuddel-Halma': 'halma', Schach: 'schach' };
    return gameInfo && (gameInfo.id || ids[gameInfo.title]);
  }
  return {
    announce: function (gameInfo, game) {
      var winner, value, bot;
      if (presence && game && game.phase === 'finished') { presence.clearPlayers(game.players || (game.player ? [game.player] : []), gameId(gameInfo)); }
      if (!game || game.phase !== 'finished') { return false; }
      winner = winningPlayer(game);
      if (achievements && !game.profileAchievementsReported && (!testMode || !testMode.excludes || !testMode.excludes(game))) { game.profileAchievementsReported = true; achievements.record(gameInfo && (gameInfo.id || gameInfo.title), game, winner && winner.id); }
      if (game.solo || game.resultAnnounced) { return false; }
      if (!winner || winner.computer) { return false; }
      bot = KnuddelsServer.getDefaultBotUser ? KnuddelsServer.getDefaultBotUser() : null;
      if (!bot || !bot.sendPublicMessage) { return false; }
      game.resultAnnounced = true; value = score(game, winner);
      bot.sendPublicMessage(text(templateFor(game.id), gameInfo.title, profile(winner), value));
      return true;
    },
    templates: current,
    saveTemplates: function (next) {
      var value = persistence();
      if (!valid(next)) { return { error: 'Es werden ein bis zwölf Texte mit {{game}}, {{winner}} und {{score}} benötigt.' }; }
      if (!value || !value.setString) { return { error: 'Die Vorlagen konnten nicht gespeichert werden.' }; }
      value.setString(KEY, JSON.stringify(next)); return { templates: current() };
    },
    preview: function () {
      return current().map(function (template, index) { return { title: 'Variante ' + (index + 1), text: text(template, index === 1 ? 'Knuffeln' : index === 2 ? 'Billard' : 'Knack', index === 1 ? '°>Mia|/w Mia<°' : index === 2 ? '°>Sam|/w Sam<°' : '°>Alex|/w Alex<°', index === 2 ? null : index === 1 ? 247 : 31) }; });
    }
  };
};
