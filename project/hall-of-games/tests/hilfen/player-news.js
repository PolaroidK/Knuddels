// Verwendet in Verträgen dieselben erzeugten News-Quellen wie der echte Build.
const fs = require('node:fs');
const path = require('node:path');
const { preparePlayerNews } = require('../../tools/build-player-news');
const root = path.resolve(__dirname, '../..');
const prepared = preparePlayerNews(root, require('../../contracts/game-packages'));
function readPlayerNewsSource(file) {
  const source = path.join(root, 'src', file);
  return (prepared.get(source) || fs.readFileSync(source)).toString('utf8');
}
module.exports = { readPlayerNewsSource };
