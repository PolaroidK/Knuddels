// Serverautoritativer Mau-Mau-Zustand; fremde Handkarten bleiben privat.
HOG.game.createMauMauMatch = function (random) {
  var games = {}, serial = 0, colours = ['red', 'yellow', 'blue', 'green', 'orange', 'purple', 'pink', 'turquoise'], deck = HOG.game.createMauMauDeck(random), rules = HOG.game.createMauMauRules(), lifecycle = HOG.game.createMauMauGameLifecycle(games);
  function key(value) { return String(value); }
  function gameFor(id) { return games[key(id)] || null; }
  function player(game, id) { return game && game.players.filter(function (entry) { return entry.id === key(id); })[0]; }
  function active(game) { return game.players.filter(function (entry) { return !entry.resigned; }); }
  function current(game) { return player(game, game.turn); }
  function freeColour(used) { return colours.filter(function (colour) { return used.indexOf(colour) < 0; })[0]; }
  function roster(input) { var used = []; return (input || []).map(function (entry) { var colour = colours.indexOf(entry.colour) >= 0 && used.indexOf(entry.colour) < 0 ? entry.colour : freeColour(used); used.push(colour); return { id: key(entry.id), nick: String(entry.nick), colour: colour, computer: !!entry.computer, level: entry.level, hand: [], mauCalled: false, mauGrace: 0, resigned: false }; }); }
  function refill(game) { var bottom; if (game.deck.length || game.discard.length < 2) { return; } bottom = game.discard.splice(0, game.discard.length - 1); game.deck = deck.shuffle(bottom); }
  function take(game, count) { var result = []; while (result.length < count) { refill(game); if (!game.deck.length) { break; } result.push(game.deck.pop()); } return result; }
  function advance(game, steps) { var list = active(game), index, offset; if (list.length < 2) { return; } index = list.map(function (entry) { return entry.id; }).indexOf(game.turn); for (offset = 0; offset < (steps || 1); offset += 1) { index = (index + game.direction + list.length) % list.length; } game.turn = list[index].id; }
  function finish(game, winner, notice) { game.phase = 'finished'; game.winner = winner.id; game.notice = notice || winner.nick + ' gewinnt Mau-Mau!'; }
  function playable(game, entry) { return rules.legalCards(game, entry); }
  function afterCard(game, entry, card) { var effect = rules.effect(card), steps = 1; if (entry.hand.length === 1) { entry.mauCalled = false; entry.mauGrace = Date.now() + 900; }
    if (!entry.hand.length) { finish(game, entry, entry.nick + ' legt die letzte Karte ab und gewinnt!'); return; }
    if (effect.draw) { game.pendingDraw += effect.draw; }
    if (effect.reverse) { game.direction *= -1; }
    if (effect.skip) { steps = 2; }
    advance(game, steps); game.notice = current(game).nick + ' ist am Zug.';
  }
  function initialTop(game) { var card = game.deck.pop(); while (card && card.rank === 'J') { game.deck.unshift(card); card = game.deck.pop(); } return card; }
  function start(input, options) { var players = roster(input), game, top; if (players.length < 2 || players.length > 4 || players.some(function (entry) { return gameFor(entry.id); })) { return { error: 'Mau-Mau benötigt zwei bis vier freie Spielende.' }; }
    game = { id: 'mau-mau-' + (++serial), players: players, phase: 'active', deck: deck.shuffle(deck.cards()), discard: [], turn: players[0].id, direction: 1, pendingDraw: 0, stacking: !!(options && options.stacking), drawnCardId: null, winner: null, notice: '' };
    players.forEach(function (entry) { entry.hand = take(game, 5); }); top = initialTop(game); if (!top) { return { error: 'Das Kartendeck konnte nicht vorbereitet werden.' }; }
    game.top = top; game.currentSuit = top.suit; game.discard.push(top); game.notice = players[0].nick + ' beginnt.'; players.forEach(function (entry) { games[entry.id] = game; }); return { game: game, notice: game.notice };
  }
  function play(id, cardId, suit) { var game = gameFor(id), entry = player(game, id), card, effect; if (!game || !entry || entry.resigned || game.phase !== 'active' || current(game) !== entry) { return { error: 'Du bist gerade nicht am Zug.' }; }
    card = entry.hand.filter(function (item) { return item.id === cardId; })[0]; if (!card || playable(game, entry).map(function (item) { return item.id; }).indexOf(card.id) < 0) { return { error: 'Diese Karte passt gerade nicht.' }; }
    effect = rules.effect(card); if (effect.chooseSuit && deck.suits.indexOf(suit) < 0) { return { error: 'Wähle für den Buben eine Farbe.' }; }
    entry.hand.splice(entry.hand.indexOf(card), 1); game.discard.push(card); game.top = card; game.currentSuit = effect.chooseSuit ? suit : card.suit; game.drawnCardId = null; afterCard(game, entry, card); return { game: game, notice: game.notice };
  }
  function draw(id) { var game = gameFor(id), entry = player(game, id), cards, card; if (!game || !entry || entry.resigned || game.phase !== 'active' || current(game) !== entry || game.drawnCardId) { return { error: 'Du kannst gerade keine Karte ziehen.' }; }
    cards = take(game, game.pendingDraw || 1); entry.hand = entry.hand.concat(cards); if (entry.hand.length > 1) { entry.mauCalled = false; entry.mauGrace = 0; } game.pendingDraw = 0; card = cards[0];
    if (cards.length === 1 && card && rules.matches(card, game.top, game.currentSuit)) { game.drawnCardId = card.id; game.notice = entry.nick + ' zieht eine passende Karte und darf sie direkt ablegen.'; return { game: game, notice: game.notice }; }
    advance(game, 1); game.notice = entry.nick + ' zieht ' + cards.length + ' Karte' + (cards.length === 1 ? '' : 'n') + '.'; return { game: game, notice: game.notice };
  }
  function callMau(id) { var game = gameFor(id), entry = player(game, id); if (!game || !entry || entry.resigned || game.phase !== 'active' || entry.hand.length !== 1) { return { error: 'Mau kannst du nur mit genau einer Karte ansagen.' }; } entry.mauCalled = true; entry.mauGrace = 0; game.notice = entry.nick + ' ruft Mau!'; return { game: game, notice: game.notice }; }
  function catchMau(id) { var game = gameFor(id), entry = player(game, id), target; if (!game || !entry || entry.resigned || game.phase !== 'active' || current(game) !== entry) { return { error: 'Du kannst Mau gerade nicht fangen.' }; }
    target = active(game).filter(function (item) { return item.id !== entry.id && item.hand.length === 1 && !item.mauCalled && Date.now() >= item.mauGrace; })[0]; if (!target) { return { error: 'Niemand hat gerade ein offenes Mau.' }; }
    target.hand = target.hand.concat(take(game, 2)); target.mauGrace = 0; game.notice = entry.nick + ' fängt ' + target.nick + ' – zwei Strafkarten!'; return { game: game, notice: game.notice };
  }
  function resign(id) { var game = gameFor(id), entry = player(game, id), left; if (!game || !entry || entry.resigned || game.phase !== 'active') { return { error: 'Keine laufende Partie.' }; }
    entry.resigned = true; left = active(game); if (left.length === 1) { finish(game, left[0], entry.nick + ' gibt auf – ' + left[0].nick + ' gewinnt.'); } else { if (game.turn === entry.id) { game.turn = left[0].id; } game.notice = entry.nick + ' gibt auf.'; } return { game: game, notice: game.notice };
  }
  function snapshot(game, id, notice) { var me = player(game, id), catchable; if (!me) { return { phase: 'idle', notice: notice || '' }; } catchable = active(game).filter(function (entry) { return entry.id !== me.id && entry.hand.length === 1 && !entry.mauCalled && Date.now() >= entry.mauGrace; })[0]; return { id: game.id, phase: game.phase, notice: notice || game.notice, turn: game.turn === me.id ? 'you' : 'opponent', turnDeadline: game.turnDeadline || null, player: { id: me.id, nick: me.nick, colour: me.colour, hand: me.hand, handCount: me.hand.length, mauCalled: me.mauCalled }, players: game.players.map(function (entry) { return { id: entry.id, nick: entry.nick, colour: entry.colour, handCount: entry.hand.length, mauCalled: entry.mauCalled, resigned: entry.resigned, computer: entry.computer, active: game.phase === 'active' && !entry.resigned && entry.id === game.turn }; }), top: game.top, currentSuit: game.currentSuit, deckCount: game.deck.length, discardCount: game.discard.length, pendingDraw: game.pendingDraw, stacking: game.stacking, legal: { cards: game.phase === 'active' && !me.resigned && current(game) === me ? playable(game, me).map(function (card) { return card.id; }) : [], draw: game.phase === 'active' && !me.resigned && current(game) === me && !game.drawnCardId, mau: !me.resigned && me.hand.length === 1 && !me.mauCalled && game.phase === 'active', catchMau: game.phase === 'active' && !me.resigned && current(game) === me && !!catchable, resign: game.phase === 'active' && !me.resigned }, caught: catchable && catchable.id, winner: game.winner === me.id ? 'you' : game.winner ? 'opponent' : null }; }
  return { start: start, play: play, draw: draw, callMau: callMau, catchMau: catchMau, resign: resign, snapshot: snapshot, getGame: gameFor, remove: lifecycle.remove, releasePlayer: lifecycle.releasePlayer, activeGameCount: lifecycle.activeGameCount, rules: rules };
};
