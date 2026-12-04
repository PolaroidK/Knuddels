// Deklariert Auslieferung und tatsächlich geladene gemeinsame Abhängigkeiten.
// Der Builder enthält keine zweite Liste von Spiel- oder Assetabhängigkeiten.
const poolClient = ['app/pool/', 'styles/pool/'];
const poolBackend = ['shared/pool/', 'games/billiard/ui/HogBilliardGuide.js'];
// Einmalige Backendquellen für die identische Physik im Browser.
const poolClientRuntime = [
  {
    source: 'shared/pool/physics/pool-geometry.js',
    target: 'app/pool/pool-geometry.js'
  },
  {
    source: 'shared/pool/physics/pool-physics-core.js',
    target: 'app/pool/pool-physics-core.js'
  }
];
const frameClient = ['app/channel-theme.js', 'app/hog-board-result.js', 'app/gameFrame.js', 'app/gameViewportMetrics.js', 'styles/hog-board-result.css', 'styles/game-frame.css', 'styles/game-overlays.css', 'styles/game-viewport.css'];
const stateClient = ['app/hog-runtime-activity.js', 'app/hog-state-sync.js'];
const helpClient = ['app/game-help.js', 'styles/game-help.css'];
const noticeClient = ['app/game-notice.js'];
const resignClient = ['app/hog-resign-confirmation.js'];
const victoryClient = ['app/hog-victory-overlay.js', 'app/hog-victory-particles.js', 'app/hog-victory-timeline.js', 'app/hog-victory-sound.js', 'app/hog-victory-fireworks.js', 'app/hog-victory.js'];
const soundClient = ['app/hog-sound-catalog.js', 'app/hog-sound.js'];
const gameSoundClient = soundClient.concat(['app/hog-game-sounds.js']);
const defeatClient = soundClient.concat(['app/hog-defeat.js']);
const defeatAssets = ['assets/audio/hog-defeat.wav'];
const fullSoundClient = gameSoundClient.concat(['app/hog-defeat.js']);
const turnSoundAssets = ['assets/audio/hog-turn-notification.wav', 'assets/audio/hog-time-warning.wav', 'assets/audio/hog-action-error.wav', 'assets/audio/hog-defeat.wav'];
const gameCueAssets = turnSoundAssets.concat(['assets/audio/hog-game-start.wav']);
const cardCueAssets = turnSoundAssets.concat(['assets/audio/hog-card-shuffle.wav']);
const diceSoundAssets = ['assets/audio/hog-dice-roll.wav'];
const diceClient = ['app/hog-dice3d-math.js','app/hog-dice3d-assets.js','app/hog-dice3d-scene.js','app/hog-dice3d.js','app/hog-dice3d-value-highlight.js','app/hog-player-dice-colours.js','app/hog-dice-result-motion.js','app/hog-dice-roll.js'];
const diceArenaClient = ['app/hog-dice3d-math.js','app/hog-dice3d-assets.js','app/hog-dice3d-scene.js','app/hog-dice3d.js','app/hog-dice-arena-assets.js','app/hog-dice-arena-layout.js','app/hog-dice-throw-physics.js','app/hog-dice-arena-orientation.js','app/hog-dice-arena-motion.js','app/hog-dice-arena-tray.js','app/hog-dice-arena-animation.js','app/hog-dice-arena.js','styles/hog-dice-arena.css'];
const diceAssets = ['assets/dice/hog-classic-3d/', 'assets/dice/player/'];
const poolAssets = ['assets/pool/billiard-table-3d-v2.jpg', 'assets/pool/pool-cue-3d-v2.png', 'assets/pool/balls/'];

module.exports = {
  domino: {
    assets: gameCueAssets.concat(['assets/figures/full/', 'assets/game-art/domino.png', 'assets/nicklist/domino.png', 'assets/audio/hog-piece-place.wav']),
    backendDependencies: ['DominoTiles', 'DominoRules'].map(function (name) { return 'games/domino/domain/' + name + '.js'; }),
    clientDependencies: [].concat(stateClient, helpClient, resignClient, gameSoundClient, ['app/hog-victory-sound.js', 'app/hog-event-playback.js']),
    clientRuntimeModules: ['DominoTiles', 'DominoRules'].map(function (name) {
      return { source: 'games/domino/domain/' + name + '.js', target: 'games/domino/app/' + name.replace('Domino', 'domino-').toLowerCase() + '.js' };
    })
  },
  knuddelnetz: {
    assets: gameCueAssets.concat(['assets/game-art/knuddelnetz.png', 'assets/nicklist/knuddelnetz.png']).concat(["assets/audio/hog-piece-place.wav", "assets/audio/hog-dice-roll.wav"]),
    backendDependencies: ['NetzTiles', 'NetzGeometry', 'NetzPlacement', 'NetzRules'].map(function (name) { return 'games/knuddelnetz/domain/' + name + '.js'; }),
    clientDependencies: fullSoundClient.concat(['app/hog-victory-sound.js']).concat([].concat(stateClient, helpClient, resignClient, diceArenaClient, ['app/hog-event-playback.js'])),
    clientRuntimeModules: ['NetzTiles', 'NetzGeometry', 'NetzPlacement', 'NetzRules'].map(function (name) {
      return { source: 'games/knuddelnetz/domain/' + name + '.js', target: 'games/knuddelnetz/app/' + name.replace('Netz', 'netz-').toLowerCase() + '.js' };
    })
  },
  knuddelmeister: {
    assets: gameCueAssets.concat(['assets/figures/full/', 'assets/game-art/knuddelmeister.png', 'assets/nicklist/knuddelmeister.png']).concat(["assets/audio/hog-piece-place.wav", "assets/audio/hog-piece-capture.wav", "assets/audio/hog-card-play.wav"]),
    backendDependencies: ['games/knuddelmeister/domain/MeisterCards.js'],
    clientDependencies: fullSoundClient.concat(['app/hog-victory-sound.js']).concat([].concat(stateClient, helpClient, resignClient, ['app/hog-event-playback.js'])),
    clientRuntimeModules: [{ source: 'games/knuddelmeister/domain/MeisterCards.js', target: 'games/knuddelmeister/app/meister-cards.js' }]
  },
  knuddelkatapult: {
    assets: defeatAssets.concat(['assets/figures/full/', 'assets/nicklist/knuddelkatapult.png']).concat(["assets/audio/hog-game-start.wav"]),
    backendDependencies: ['games/knuddelkatapult/domain/', 'games/knuddelkatapult/ui/HogKnuddelkatapultGuide.js'],
    clientDependencies: defeatClient.concat(['app/hog-victory-sound.js', 'app/game-help.js', 'styles/game-help.css', 'app/hog-resign-confirmation.js', 'app/hog-landscape-view.js', 'styles/hog-landscape-view.css']),
    clientRuntimeModules: ['KatapultBodies', 'KatapultContacts', 'KatapultSolver', 'KatapultTrajectory', 'KatapultPrecisionLevels', 'KatapultBastionLevels', 'KatapultMasterLevels', 'KatapultLevelCatalog', 'KatapultLevel', 'KatapultMatch', 'KatapultProgressState'].map(function (name) {
      return { source: 'games/knuddelkatapult/domain/' + name + '.js', target: 'games/knuddelkatapult/app/physics/' + name + '.js' };
    }).concat([{ source: 'games/knuddelkatapult/ui/HogKnuddelkatapultGuide.js', target: 'games/knuddelkatapult/app/katapult-guide.js' }])
  },
  shared: { clientDependencies: frameClient },
  billiard: { assets: poolAssets, clientDependencies: [].concat(helpClient, resignClient, victoryClient, poolClient), backendDependencies: poolBackend, clientRuntimeModules: poolClientRuntime },
  dame: { assets: turnSoundAssets.concat(['assets/figures/full/','assets/boards/navy-gold-chessboard-v1.png', 'assets/audio/hog-game-start.wav', 'assets/audio/hog-piece-place.wav', 'assets/audio/hog-piece-capture.wav']), clientDependencies: [].concat(stateClient, helpClient, noticeClient, resignClient, victoryClient, gameSoundClient) },
  'four-knuddel': { assets: gameCueAssets.concat(['assets/figures/full/']).concat(["assets/audio/hog-piece-place.wav"]), clientDependencies: fullSoundClient.concat(['app/hog-victory-sound.js']).concat([].concat(stateClient, helpClient, noticeClient, resignClient) )},
  halma: { assets: gameCueAssets.concat(['assets/figures/full/']).concat(["assets/audio/hog-piece-place.wav"]), clientDependencies: fullSoundClient.concat([].concat(stateClient, helpClient, resignClient, victoryClient) )},
  knack: { assets: cardCueAssets.concat(['assets/cards/french/','assets/figures/full/']).concat(["assets/audio/hog-card-play.wav", "assets/audio/hog-card-draw.wav"]), clientDependencies: fullSoundClient.concat([].concat(stateClient, helpClient, victoryClient, ['app/hog-french-cards.js']) )},
  'knuddel-aergere-dich-nicht': { assets: gameCueAssets.concat(diceAssets.concat(diceSoundAssets, ['assets/figures/full/', 'assets/brand/hall-of-games-emblem-silver-v3.png', 'assets/game-art/knuddel-aergere-dich-nicht-board-v1.png'])).concat(["assets/audio/hog-piece-place.wav", "assets/audio/hog-piece-capture.wav"]), clientDependencies: [].concat(stateClient, helpClient, resignClient, victoryClient, diceArenaClient, fullSoundClient, ['app/hog-event-playback.js']) },
  knuddelcode: { assets: gameCueAssets.concat(['assets/figures/full/']).concat(["assets/audio/hog-piece-place.wav"]), clientDependencies: fullSoundClient.concat([].concat(stateClient, helpClient, noticeClient, resignClient, victoryClient) )},
  knuddelgans: { assets: gameCueAssets.concat(diceAssets.concat(diceSoundAssets, ['assets/boards/knuddelgans-board-v10.png', 'assets/figures/full/'])).concat(["assets/audio/hog-piece-place.wav", "assets/audio/hog-piece-capture.wav"]), clientDependencies: [].concat(stateClient, helpClient, resignClient, victoryClient, diceArenaClient, fullSoundClient, ['app/hog-event-playback.js', 'app/hog-board-viewport.js']) },
  knuddelkaestchen: { assets: gameCueAssets.concat(['assets/figures/full/']).concat(["assets/audio/hog-piece-place.wav"]), clientDependencies: fullSoundClient.concat([].concat(stateClient, helpClient, noticeClient, resignClient, victoryClient) )},
  knuddelkreuz: { assets: gameCueAssets.concat(diceAssets.concat(diceSoundAssets)), clientDependencies: [].concat(stateClient, helpClient, noticeClient, resignClient, victoryClient, fullSoundClient, ['app/hog-dice3d-math.js','app/hog-dice3d-assets.js','app/hog-dice3d-scene.js','app/hog-dice3d.js','app/hog-dice3d-value-highlight.js','app/hog-dice-result-motion.js','app/hog-dice-roll.js']) },
  knuddelleiter: { assets: gameCueAssets.concat(diceAssets.concat(diceSoundAssets, ['assets/figures/full/'])).concat(["assets/audio/hog-piece-place.wav"]), clientDependencies: [].concat(stateClient, helpClient, resignClient, victoryClient, diceArenaClient, fullSoundClient, ['app/hog-event-playback.js', 'app/hog-board-viewport.js']) },
  knuddelminen: { assets: gameCueAssets.concat(['assets/figures/full/']).concat(["assets/audio/hog-piece-place.wav"]), clientDependencies: fullSoundClient.concat([].concat(stateClient, helpClient, noticeClient, resignClient, victoryClient) )},
  knuddelmory: { assets: cardCueAssets.concat(["assets/audio/hog-card-play.wav"]), clientDependencies: fullSoundClient.concat([].concat(stateClient, helpClient, noticeClient, resignClient, victoryClient) )},
  knuddelmuehle: { assets: gameCueAssets.concat(['assets/figures/full/']).concat(["assets/audio/hog-piece-place.wav", "assets/audio/hog-piece-capture.wav"]), clientDependencies: fullSoundClient.concat([].concat(stateClient, helpClient, noticeClient, resignClient, victoryClient) )},
  knuddelmerkmale: { assets: gameCueAssets.concat(["assets/audio/hog-piece-place.wav"]), clientDependencies: fullSoundClient.concat([].concat(stateClient, helpClient, noticeClient, resignClient, victoryClient) )},
  knuddelpfade: { assets: gameCueAssets.concat(['assets/figures/full/']).concat(["assets/audio/hog-piece-place.wav", "assets/audio/hog-piece-capture.wav"]), clientDependencies: fullSoundClient.concat([].concat(stateClient, helpClient, noticeClient, resignClient, victoryClient) )},
  knuddelpoker: { assets: gameCueAssets.concat(diceAssets.concat(diceSoundAssets, ['assets/figures/full/', 'assets/pool/knuddelpoker-tabletop-v2.png'])), clientDependencies: [].concat(stateClient, helpClient, noticeClient, resignClient, victoryClient, diceClient, fullSoundClient, ['app/hog-dice-throw-physics.js']) },
  knuddelrennen: { assets: gameCueAssets.concat(diceAssets.concat(diceSoundAssets, ['assets/figures/full/', 'assets/figures/race/', 'assets/boards/knuddelrennen-raceboard-v2.png'])).concat(["assets/audio/hog-piece-place.wav"]), clientDependencies: [].concat(stateClient, helpClient, resignClient, victoryClient, diceArenaClient, fullSoundClient) },
  knuddelturm: { assets: gameCueAssets.concat(['assets/figures/full/']).concat(["assets/audio/hog-piece-place.wav"]), clientDependencies: fullSoundClient.concat(['app/hog-victory-sound.js']).concat([].concat(stateClient, helpClient, noticeClient, resignClient) )},
  knuddelzehn: { assets: gameCueAssets.concat(diceAssets.concat(diceSoundAssets, ['assets/figures/full/', 'assets/pool/knuddelpoker-tabletop-v2.png'])), clientDependencies: [].concat(stateClient, helpClient, resignClient, victoryClient, diceClient, fullSoundClient, ['app/hog-dice-throw-physics.js']) },
  knuffeln: { assets: gameCueAssets.concat(diceAssets.concat(diceSoundAssets, ['assets/scorecards/', 'assets/game-art/knuffeln-card.jpg'])), clientDependencies: [].concat(stateClient, helpClient, noticeClient, resignClient, diceClient, fullSoundClient.concat(['app/hog-victory-sound.js']), ['app/hog-dice-throw-physics.js', 'styles/hog-dice-result.css']) },
  knuno: { assets: cardCueAssets.concat(['assets/cards/knuno/','assets/brand/hall-of-games-emblem-silver-v3.png']).concat(["assets/audio/hog-card-draw.wav", "assets/audio/hog-card-play.wav"]), clientDependencies: fullSoundClient.concat([].concat(stateClient, helpClient, noticeClient, resignClient, victoryClient) )},
  'mau-mau': { assets: ['assets/cards/french/','assets/figures/full/', 'assets/audio/hog-card-draw.wav', 'assets/audio/hog-card-play.wav', 'assets/audio/hog-card-shuffle.wav'].concat(turnSoundAssets), clientDependencies: [].concat(stateClient, helpClient, noticeClient, victoryClient, gameSoundClient, ['app/hog-french-cards.js']) },
  'nine-ball': { assets: poolAssets, clientDependencies: [].concat(helpClient, resignClient, victoryClient, poolClient), backendDependencies: poolBackend, clientRuntimeModules: poolClientRuntime },
  reversi: { assets: gameCueAssets.concat(['assets/figures/full/']).concat(["assets/audio/hog-piece-place.wav"]), clientDependencies: fullSoundClient.concat([].concat(stateClient, helpClient, noticeClient, resignClient) )},
  schach: { assets: gameCueAssets.concat(['assets/chess/','assets/chess3d/','assets/boards/navy-gold-chessboard-v1.png']).concat(["assets/audio/hog-piece-place.wav", "assets/audio/hog-piece-capture.wav"]), clientDependencies: fullSoundClient.concat([].concat(stateClient, helpClient, noticeClient, resignClient, victoryClient) )},
  snooker: { assets: poolAssets.concat(['assets/pool/snooker-balls/']), clientDependencies: [].concat(helpClient, resignClient, victoryClient, poolClient), backendDependencies: poolBackend, clientRuntimeModules: poolClientRuntime },
  speedball: { assets: poolAssets, clientDependencies: [].concat(helpClient, resignClient, victoryClient, poolClient), backendDependencies: poolBackend.concat(['games/billiard/domain/EightBallPocketRule.js','games/billiard/domain/EightBallSnapshot.js','games/billiard/domain/EightBallGroupNotice.js','games/billiard/domain/EightBallGameState.js','games/billiard/domain/EightBallShotResolver.js']), clientRuntimeModules: poolClientRuntime },
};
