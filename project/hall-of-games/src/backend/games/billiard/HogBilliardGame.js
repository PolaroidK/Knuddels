// Baut das vollständige 8-Ball-Spielpaket aus einmalig geladener Billardtechnik.
require('server/games/billiard/ui/HogBilliardGuide.js');
require('server/games/billiard/domain/EightBallPocketRule.js');
require('server/games/billiard/domain/EightBallSnapshot.js');
require('server/games/billiard/domain/EightBallGroupNotice.js');
require('server/games/billiard/domain/EightBallComputerPlanning.js');
require('server/games/billiard/domain/EightBallGameState.js');
require('server/games/billiard/domain/EightBallShotResolver.js');
require('server/games/billiard/domain/EightBallMatch.js');

HOG.games.billiard = {
  create: function (shared) {
    var eightBallOverlay = HOG.ui.createPoolOverlay(shared.settings), nineBallOverlay = HOG.ui.createPoolOverlay(shared.settings, { gameId: 'nine-ball', stateType: 'hog:nineball:state', pagePath: 'games/nine-ball/index.html' }), snookerOverlay = HOG.ui.createPoolOverlay(shared.settings, { gameId: 'snooker', stateType: 'hog:snooker:state', pagePath: 'games/snooker/index.html' }), speedballOverlay = HOG.ui.createPoolOverlay(shared.settings, { gameId: 'speedball', stateType: 'hog:speedball:state', pagePath: 'games/speedball/index.html' }), presentation = HOG.core.createBilliardLobbyPresentation(), lobby, eightBallEvents, nineBallEvents, snookerEvents, speedballEvents, eventForVariant, allEvents;
    function callbacks(overlay, title) {
      return {
        openTable: overlay.openTable, openTableForUser: overlay.openTableForUser,
        onGameFinished: function (game) { if (shared.results) { shared.results.announce({ title: title }, game); } },
        onFinished: function (game) { HOG.core.finishLobbyGame(lobby, game); },
        reopenLobby: function (user) { overlay.close(user); lobby.open(user); }
      };
    }
    eightBallEvents = HOG.ui.createEightBallEvents(HOG.game.createEightBallMatch(), callbacks(eightBallOverlay, 'Billard'));
    nineBallEvents = HOG.ui.createPoolEvents(HOG.game.createNineBallMatch(), callbacks(nineBallOverlay, '9-Ball'), { eventPrefix: 'hog:nineball' });
    snookerEvents = HOG.ui.createPoolEvents(HOG.game.createSnookerMatch(), callbacks(snookerOverlay, 'Snooker'), { eventPrefix: 'hog:snooker' });
    speedballEvents = HOG.ui.createPoolEvents(HOG.game.createSpeedballMatch(), callbacks(speedballOverlay, 'Speedball'), { eventPrefix: 'hog:speedball', solo: true, gameTimerMs: function (game) { return Math.max(0, game.deadline - Date.now()); } });
    eventForVariant = function (variant) {
      if (variant === 'nine-ball') { return nineBallEvents; }
      if (variant === 'snooker') { return snookerEvents; }
      if (variant === 'speedball') { return speedballEvents; }
      return eightBallEvents;
    };
    allEvents = [eightBallEvents, nineBallEvents, snookerEvents, speedballEvents];
    lobby = HOG.ui.createPoolLobby(shared.lobbyFactory, eightBallEvents, {
      subtitle: presentation.subtitle,
      variants: presentation.variants,
      ruleVariants: presentation.ruleVariants,
      help: presentation.help,
      options: HOG.core.withAiLevelOption([
        { id: 'opponent', label: 'Gegner', values: ['Spieler', 'Computer'], default: 'Computer' },
        { id: 'callShot', label: 'Ansagepflicht', type: 'toggle', default: false, when: { id: 'variant', value: 'eight-ball' } },
        { id: 'safetyShots', label: 'Sicherheitsstöße', type: 'toggle', default: false, when: { id: 'variant', value: 'eight-ball' } },
        { id: 'allFouls', label: 'Bande nach Kontakt', type: 'toggle', default: false, when: { id: 'variant', value: 'eight-ball' } },
        { id: 'eightOpposite', label: 'Acht gegenüber letztem Loch', type: 'toggle', default: false, when: { id: 'variant', value: 'eight-ball' } }
      ], { id: 'opponent', value: 'Computer' }, { label: 'Stärke', position: 1 }),
      events: allEvents, eventForVariant: eventForVariant,
      startSolo: function (user, data, session) { if (data.variant !== 'speedball') { return false; } speedballEvents.startComputer(user, { timeout: false }, session); return true; },
      settings: function (options, data) {
        var settings = { level: HOG.core.aiLevels.normalize(options.level), timeout: data.timeout };
        if (data.variant === 'eight-ball') { settings.callShot = !!options.callShot; settings.safetyShots = !!options.safetyShots; settings.allFouls = !!options.allFouls; settings.eightOpposite = !!options.eightOpposite; }
        return settings;
      }
    });
    return {
      id: 'billiard', catalog: { id: 'billiard', title: 'Billard', subtitle: '8-Ball · 9-Ball · Snooker · Speedball', description: 'Wähle am Tisch deine Billard-Disziplin.', icon: 'billiard', image: 'assets/game-art/billiard-card.jpg' },
      eventPrefixes: ['hog:lobby:billiard:', 'hog:8ball:', 'hog:nineball:', 'hog:snooker:', 'hog:speedball:', 'hog:close-billiard', 'hog:close-nine-ball', 'hog:close-snooker', 'hog:close-speedball'],
      onEventReceived: function (user, type, data, session) {
        if (type === 'hog:close-billiard') { eightBallEvents.onUserLeft(user); eightBallOverlay.close(user); }
        else if (type === 'hog:close-nine-ball') { nineBallEvents.onUserLeft(user); nineBallOverlay.close(user); }
        else if (type === 'hog:close-snooker') { snookerEvents.onUserLeft(user); snookerOverlay.close(user); }
        else if (type === 'hog:close-speedball') { speedballEvents.onUserLeft(user); speedballOverlay.close(user); }
        else if (type.indexOf('hog:lobby:billiard:') === 0) { lobby.onEventReceived(user, type, data, session); }
        else { eventForVariant(type.indexOf('hog:nineball:') === 0 ? 'nine-ball' : type.indexOf('hog:snooker:') === 0 ? 'snooker' : type.indexOf('hog:speedball:') === 0 ? 'speedball' : 'eight-ball').onEventReceived(user, type, data, session); }
      },
      onUserLeft: function (user) { lobby.onUserLeft(user); }, activeGameCount: lobby.activeGameCount,
      drain: lobby.drain, notifyShutdown: lobby.notifyShutdown, lobby: lobby
    };
  }
};
