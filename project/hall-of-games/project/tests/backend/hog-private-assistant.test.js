const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function assistant() {
  const context = { HOG: { core: {} } }, root = path.resolve(__dirname, '..', '..', 'src', 'backend', 'core');
  ['HogPrivateAssistantIntent', 'HogPrivateAssistantAnswers', 'HogPrivateAssistant'].forEach((name) => vm.runInNewContext(fs.readFileSync(path.join(root, name + '.js'), 'utf8'), context, { filename: name + '.js' }));
  return context.HOG.core.createPrivateAssistant();
}
function message(text, replies, roles) { const user = roles || {}; return { getText: () => text, getAuthor: () => ({ isChannelModerator: () => !!user.moderator, isAppManager: () => !!user.manager }), sendReply: (reply) => replies.push(reply) }; }

test('beantwortet private HOG-Fragen mit dem passenden nächsten Schritt', () => {
  const helper = assistant(), replies = [];
  assert.equal(helper.reply(message('Wie trete ich einer Partie bei?', replies)), true); assert.match(replies.at(-1), /\/games/);
  assert.equal(helper.reply(message('Wo sehe ich die Rangliste?', replies)), true); assert.match(replies.at(-1), /Bestenliste/);
  assert.equal(helper.reply(message('Wie abonniere ich den Newsletter?', replies)), true); assert.match(replies.at(-1), /\/newsletter/);
  assert.equal(helper.reply(message('Wo kann ich einen Fehler melden?', replies)), true); assert.match(replies.at(-1), /\/bug/);
  assert.equal(helper.reply(message('Wie öffne ich /hog?', replies, { moderator: true })), true); assert.match(replies.at(-1), /\/hog/);
  assert.equal(helper.reply(message('Was macht /hog?', replies, { manager: true })), true); assert.match(replies.at(-1), /Spiele sperren oder freigeben/); assert.match(replies.at(-1), /Saisons pflegen/);
});

test('lässt private Gespräche ohne erkennbare HOG-Frage unbehelligt', () => {
  const helper = assistant(), replies = [];
  assert.equal(helper.reply(message('Hallo, wie geht es dir?', replies)), false);
  assert.equal(helper.reply(message('Ich spiele später noch etwas.', replies)), false);
  assert.equal(replies.length, 0);
});

test('versteht verschiedene Satzmuster und Schreibweisen derselben HOG-Anliegen', () => {
  const helper = assistant(), replies = [];
  assert.equal(helper.reply(message('Gibt es gerade eine freie Runde?', replies)), true); assert.match(replies.at(-1), /offenen Lobbys/);
  assert.equal(helper.reply(message('Wo finde ich Mitspieler', replies)), true); assert.match(replies.at(-1), /offenen Lobbys/);
  assert.equal(helper.reply(message('Kann ich bei jemandem mitspielen?', replies)), true); assert.match(replies.at(-1), /eröffne dort selbst/);
  assert.equal(helper.reply(message('Wieso sehe ich meinen Rang nicht?', replies)), true); assert.match(replies.at(-1), /Rangliste/);
  assert.equal(helper.reply(message('Wie melde ich einen Fehelr?', replies)), true); assert.match(replies.at(-1), /\/bug/);
  assert.equal(helper.reply(message('Wie bestelle ich den Newsleter ab?', replies)), true); assert.match(replies.at(-1), /\/newsletter/);
  assert.equal(helper.reply(message('Ich möchte mich für die neue Saison anmelden.', replies)), true); assert.match(replies.at(-1), /Saison anzeigen/);
  assert.equal(helper.reply(message('Kannst du mir die Regeln erklären?', replies)), true); assert.match(replies.at(-1), /Spieleübersicht/);
});

test('verweist normale Nutzer bei /hog auf den Spielbereich statt auf die Verwaltung', () => {
  const helper = assistant(), replies = [];
  assert.equal(helper.reply(message('Wie öffne ich /hog?', replies)), true);
  assert.match(replies.at(-1), /MCMs und AppManager/); assert.match(replies.at(-1), /\/games/);
});

test('bindet den Helfer als dokumentierten privaten Nachrichten-Hook ein', () => {
  const root = path.resolve(__dirname, '..', '..', 'src', 'backend', 'core'), modules = fs.readFileSync(path.join(root, 'HogApplicationModules.js'), 'utf8'), application = fs.readFileSync(path.join(root, 'HogApplicationComposition.js'), 'utf8');
  assert.match(modules, /'HogPrivateAssistantIntent', 'HogPrivateAssistantAnswers', 'HogPrivateAssistant'/);
  assert.match(application, /privateAssistant = HOG\.core\.createPrivateAssistant\(\)/);
  assert.match(application, /app\.onPrivateMessage = privateAssistant\.reply/);
});
