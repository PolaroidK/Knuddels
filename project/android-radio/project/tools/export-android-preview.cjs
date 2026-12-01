// Android-Ansichtsbeispiele aus den vorhandenen Vorschauquellen, keine Firebase-Schreibvorgänge.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const { PAGE_IDS, publicPage } = require('../firebase/functions/content-contract');
const root = path.resolve(__dirname, '../..');
function extract(source, name) {
  const start = source.indexOf(`function ${name}(`);
  if (start < 0) throw new Error(`Vorschaufunktion fehlt: ${name}`);
  let depth = 0, begin = source.indexOf('{', start);
  for (let i = begin; i < source.length; i++) {
    if (source[i] === '{') depth++;
    if (source[i] === '}' && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`Vorschaufunktion ist unvollständig: ${name}`);
}
async function createHomepagePreviewSnapshot() {
const teamSource = fs.readFileSync(path.join(root, 'project/firebase/hosting/preview/team-preview-data.js'), 'utf8');
const preview = path.join(root, 'project/firebase/hosting/preview');
const { dateIso, mondayIso, berlinTodayIso } = await import(pathToFileURL(path.join(preview, 'schedule-calendar.js')));
const { mockSchedule } = await import(pathToFileURL(path.join(preview, 'schedule-preview.js')));
// Immer ein leeres isoliertes Browserprofil; niemals lokale Redaktionsentwürfe exportieren.
const sandbox = { Date, Intl, Map, localStorage: { getItem: () => null }, profilePhoto: value => value, result: null };
vm.createContext(sandbox);
const source = ['normalizeProfile', 'initialTeam'].map(name => extract(teamSource, name)).join('\n');
vm.runInContext(source + '\nresult = initialTeam();', sandbox, { timeout: 1000 });
const team = JSON.parse(JSON.stringify(sandbox.result));
const current = mondayIso(berlinTodayIso()), now = Date.now();
return { version: 3, team: {...team, updatedAt: now, moderators: [], profiles: team.moderators, profileRevision: 0},
  weeks: [0, -7, 7].map(offset => {const date = new Date(current + 'T00:00:00Z'); date.setUTCDate(date.getUTCDate()+offset);
    return {...mockSchedule(dateIso(date), sandbox.localStorage), revision: 0, updatedAt: now};}),
  pages: PAGE_IDS.map(id => publicPage(id, null)) };
}
if (require.main === module) {
const target = path.join(root, '../../build/android-radio/android/generated/homepagePreviewAssets/public-radio-preview.json');
fs.mkdirSync(path.dirname(target), { recursive: true });
createHomepagePreviewSnapshot().then(snapshot => {
  fs.writeFileSync(target, JSON.stringify(snapshot));
  console.log('Android-Ansichtsbeispiele aus der Homepage-Vorschau erzeugt.');
}).catch(error => { console.error(error.message); process.exitCode = 1; });
}
module.exports = { createHomepagePreviewSnapshot };
