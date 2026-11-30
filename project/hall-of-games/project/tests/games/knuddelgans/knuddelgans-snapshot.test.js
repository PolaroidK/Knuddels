const test = require('node:test'), assert = require('node:assert/strict');
const { setup } = require('./gans-fixture');

test('versendet vollständige gültige lange Partien für alle 2/3/4 Empfänger einschließlich Wiederaufnahme unter den Budgets', () => {
  const report = [];
  for (const count of [2, 3, 4]) for (const initialSeed of [7, 73]) {
    const f = setup(count); let seed = initialSeed, rawMax = 0, wireMax = 0, actions = 0;
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const match = f.context.HOG.game.createKnuddelgansMatch(f.rules, random);
    const sessions = f.players.map(player => ({ sendEvent(type, data) {
      wireMax = Math.max(wireMax, JSON.stringify(data).length); assert.ok(JSON.stringify(data).length < 9500);
      f.messages.push({ recipient: player.id, type, data });
    } }));
    const users = f.players.map(player => ({ getUserId: () => player.id, getNick: () => player.nick }));
    const events = f.context.HOG.ui.createKnuddelgansEvents(match, { openGame: session => session, openGameForUser: user => sessions[f.players.findIndex(player => player.id === user.getUserId())] });
    const game = events.startFromLobby({ players: f.players.map(player => ({ ...player, options: { colour: player.colour } })), settings: { timeout: false } }, sessions).game;
    users.forEach((user, index) => assert.equal(f.context.HOG.core.stateSync.recover(user, { type: 'hog:gans:state', force: true }, sessions[index]), true));
    while (game.phase !== 'finished' && actions++ < 1500) {
      const active = game.turnIndex, before = game.eventSeq; events.onEventReceived(users[active], 'hog:gans:roll', {}, sessions[active]);
      assert.ok(game.eventSeq > before);
      for (let index = 0; index < count; index++) {
        const view = match.snapshot(game, f.players[index].id), packet = f.messages.filter(message => message.recipient === f.players[index].id && message.type === 'hog:gans:state').at(-1);
        rawMax = Math.max(rawMax, JSON.stringify(view).length); assert.ok(JSON.stringify(view).length < 9000); assert.ok(view.events.length <= 12);
        assert.equal(packet.data.eventSeq, game.eventSeq); assert.deepEqual(Array.from(view.players, person => person.position), Array.from(game.players, person => person.position));
        assert.ok(packet.data._hogSync && packet.data._hogSync.revision, 'tatsächliche Nachricht mit Synchronisierungskopf');
        assert.equal(view.winner, game.winner === f.players[index].id ? 'you' : game.winner ? 'opponent' : null);
        assert.ok(view.players.every(person => person.position >= 0 && person.position <= 63));
      }
      if (actions % 7 === 0) for (const user of users) assert.ok(events.restore(user));
    }
    assert.equal(game.phase, 'finished'); assert.ok(game.eventSeq > 12); assert.equal(events.activeGameCount(), 0);
    report.push({ count, initialSeed, actions, events: game.eventSeq, rawMax, wireMax, endReason: game.endReason });
  }
  console.log('Auftrag-10-Langpartien ' + JSON.stringify(report));
});

test('führt gemischte Partien mit dem tatsächlichen Computerwurf bis zu einem gültigen Abschluss', () => {
  for (const count of [2, 4]) {
    const f = setup(count); let seed = 91;
    const match = f.context.HOG.game.createKnuddelgansMatch(f.rules, () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; });
    const people = f.players.map((player, index) => ({ ...player, computer: index > 0, level: 'schwer' }));
    const game = match.start(people).game, computer = f.context.HOG.game.createKnuddelgansComputer(); let turns = 0;
    while (game.phase !== 'finished' && turns++ < 1500) { const player = game.players[game.turnIndex]; assert.ok(!(player.computer ? computer.roll(match, player) : match.roll(player.id)).error); }
    assert.equal(game.phase, 'finished'); assert.ok(game.players.every(player => player.level === 'schwer'));
  }
});
