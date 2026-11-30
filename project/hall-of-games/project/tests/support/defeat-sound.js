const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../../src/client/app');

// Prüft Spielintegration zusammen mit der echten Stummschaltung und Deduplizierung.
function attach(context, gameId, options) {
  const played = [], all = [], wins = [], stored = new Map();
  Object.defineProperty(played, 'wins', {value:wins});
  Object.defineProperty(played, 'all', { value: all });
  context.window = context;
  context.URL = URL;
  context.Audio = function (url) { this.play = () => { all.push(url); if (url.includes('hog-defeat.wav')) { played.push(url); } }; this.pause = () => {}; };
  context.sessionStorage = { getItem: key => stored.get(key) || null, setItem: (key, value) => stored.set(key, value) };
  context.Client = { ...context.Client, pageData: { ...(context.Client && context.Client.pageData), sound: true },
    playSound: url => played.push(url), prefetchSound() {}, freeSound() {} };
  context.document.body.setAttribute('data-game-id', gameId);
  context.document.currentScript = { src: 'https://hog.test/app/hog-sound.js' };
  for (const file of ['hog-sound-catalog.js', 'hog-sound.js', 'hog-defeat.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
  }
  if (options && options.lifecycle) {
    context.HogVictorySound = context.HogVictorySound || { play: value => { if (value.sound) { wins.push(value); } return null; } };
    context.setTimeout = context.setTimeout || (() => 1); context.clearTimeout = context.clearTimeout || (() => {});
    vm.runInNewContext(fs.readFileSync(path.join(root, 'hog-game-sounds.js'), 'utf8'), context);
  }
  Object.defineProperty(played, 'setEnabled', { value: value => context.HogSound.setEnabled(value) });
  return played;
}
module.exports = { attach };
