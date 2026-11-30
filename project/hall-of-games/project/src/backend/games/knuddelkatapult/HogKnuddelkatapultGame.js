// Eigenständige Solo-Levelreise über den gemeinsamen HOG-Öffnungs- und Sitzungsvertrag.
require('server/games/knuddelkatapult/ui/HogKnuddelkatapultGuide.js');
['Bodies', 'Contacts', 'Solver', 'PrecisionLevels', 'BastionLevels', 'MasterLevels', 'LevelCatalog', 'Level', 'Match', 'ProgressState'].forEach(function (name) {
  require('server/games/knuddelkatapult/domain/Katapult' + name + '.js');
});
require('server/games/knuddelkatapult/KatapultProgressStore.js');
require('server/games/knuddelkatapult/KatapultVerification.js');
require('server/games/knuddelkatapult/KatapultProgressController.js');
HOG.games.knuddelkatapult = { create: function (shared) {
  var progress = HOG.game.createKatapultProgressController(HOG.game.createKatapultProgressStore(), HOG.game.createKatapultVerification(function (callback, delay) { return setTimeout(callback, delay); }));
  var popup = HOG.ui.createGamePopup({ gameId: 'knuddelkatapult', stateType: 'hog:knuddelkatapult:state',
    file: 'games/knuddelkatapult/index.html',
    size: function () { return { width: 1000, height: 820 }; },
    data: function (user) { var initial = progress.initial(user); initial.version = HOG.version; initial.colours = HOG.core.getChannelColours(); initial.sound = !shared.settings || shared.settings.get(user).sound !== false; return initial; }
  });
  return {
    id: 'knuddelkatapult',
    catalog: { id: 'knuddelkatapult', title: 'Knuddelkatapult', subtitle: 'Levelreise',
      description: 'Befreie Knuddel in verschiedenen Bauwerken mit gezielten Würfen und physikalischen Kettenreaktionen.',
      icon: 'game-fallback', image: 'games/knuddelkatapult/assets/catalog-v1.png' },
    eventPrefixes: ['hog:close-knuddelkatapult', 'hog:knuddelkatapult:'],
    open: function (user) { return popup.openForUser(user, { matchId: 'practice' }); },
    onEventReceived: function (user, type, data, session) {
      if (type === 'hog:close-knuddelkatapult') { popup.close(user, session); }
      else { progress.handle(user, type.slice('hog:knuddelkatapult:'.length), data, session); }
    },
    onUserLeft: function () {}, notifyShutdown: progress.stop, activeGameCount: function () { return 0; }
  };
} };
