// Lädt die auswählbaren Spielpakete und registriert ihre Deskriptoren.
// Die gemeinsame Billardtechnik wird vor den Varianten exakt einmal registriert.
require('server/shared/pool/HogPoolShared.js');
require('server/games/nine-ball/HogNineBallGame.js');
require('server/games/snooker/HogSnookerGame.js');
require('server/games/speedball/HogSpeedballGame.js');
require('server/games/billiard/HogBilliardGame.js');
require('server/games/reversi/HogReversiGame.js');
require('server/games/knuddelkreuz/HogKnuddelkreuzGame.js');
require('server/games/four-knuddel/HogFourKnuddelGame.js');
require('server/games/knuddelmory/HogKnuddelmoryGame.js');
require('server/games/knuddelturm/HogKnuddelturmGame.js');
require('server/games/knuddelcode/HogKnuddelcodeGame.js');
require('server/games/knuddelkaestchen/HogKnuddelkaestchenGame.js');
require('server/games/knuddelminen/HogKnuddelminenGame.js');
require('server/games/knuddelkatapult/HogKnuddelkatapultGame.js');
require('server/games/knuddelmuehle/HogKnuddelmuehleGame.js');
require('server/games/knuddelmerkmale/HogKnuddelmerkmaleGame.js');
require('server/games/knuddelmeister/HogKnuddelmeisterGame.js');
require('server/games/knuddelnetz/HogKnuddelnetzGame.js');
require('server/games/domino/HogDominoGame.js');
require('server/games/dame/HogDameGame.js');
require('server/games/knuno/HogKnunoGame.js');
require('server/games/knuffeln/HogKnuffelnGame.js');
require('server/games/knuddelpoker/HogKnuddelpokerGame.js');
require('server/games/knuddelzehn/HogKnuddelzehnGame.js');
require('server/games/knack/HogKnackGame.js');
require('server/games/mau-mau/HogMauMauGame.js');
require('server/games/knuddel-aergere-dich-nicht/HogKnuddelAergereDichNichtGame.js');
require('server/games/knuddelleiter/HogKnuddelleiterGame.js');
require('server/games/knuddelgans/HogKnuddelgansGame.js');
require('server/games/knuddelrennen/HogKnuddelrennenGame.js');
require('server/games/knuddelpfade/HogKnuddelpfadeGame.js');
require('server/games/halma/HogHalmaGame.js');
require('server/games/schach/HogSchachGame.js');

HOG.core.installAvailableGames = function (registry, shared) {
  [HOG.games.billiard, HOG.games.reversi, HOG.games.knuddelkreuz, HOG.games.fourKnuddel, HOG.games.knuddelmory, HOG.games.knuddelturm, HOG.games.knuddelcode, HOG.games.knuddelkaestchen, HOG.games.knuddelminen, HOG.games.knuddelkatapult, HOG.games.knuddelmuehle, HOG.games.knuddelmerkmale, HOG.games.knuddelmeister, HOG.games.knuddelnetz, HOG.games.domino, HOG.games.dame, HOG.games.knuno, HOG.games.knuffeln, HOG.games.knuddelpoker, HOG.games.knuddelzehn, HOG.games.knack, HOG.games.mauMau, HOG.games.knuddelAergereDichNicht, HOG.games.knuddelleiter, HOG.games.knuddelgans, HOG.games.knuddelrennen, HOG.games.knuddelpfade, HOG.games.halma, HOG.games.schach].forEach(function (gamePackage) {
    registry.register(gamePackage.create(shared));
  });
};
