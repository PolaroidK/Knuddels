// Erzeugt einen kurzen Knuddels-Einstieg und separate Servermodule, kein Sammelbundle.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { readRelease, checkAppConfig, checkBackendConfig } = require('../lib/release-identity.cjs');
const { renderUpdatePlan } = require('../lib/update-plan.cjs');
const root = path.resolve(__dirname, '../..');
const sourceRoot = path.join(root, 'src', 'backend');
const appRoot = path.join(root, 'app');
const modules = [
  'config.js', 'core/runtime.js', 'core/http-budget.js', 'core/diagnostics.js', 'core/changes.js', 'users/identity.js',
  'core/validation.js', 'state/persistence.js', 'radio/station.js', 'radio/team.js',
  'radio/moderation.js', 'radio/announcements.js', 'radio/ticker.js', 'radio/display-settings.js', 'users/greetings.js', 'channel-texts/format.js', 'channel-texts/storage.js', 'channel-texts/templates.js', 'channel-texts/private.js', 'channel-texts/smileys.js', 'channel-texts/scheduler.js', 'channel-texts/transport.js',
  'state/initialization.js', 'wishes/export-state.js', 'wishes/control-state.js', 'wishes/storage.js', 'wishes/queue.js', 'wishes/transport.js',
  'schedule/calendar.js', 'schedule/storage.js', 'schedule/public-data.js', 'schedule/public.js', 'schedule/day.js', 'schedule/transport.js',
  'ui/snapshot.js', 'ui/session-state.js', 'transport/views.js', 'ui/loading.js', 'ui/content.js', 'ui/sessions.js', 'users/nicklist-storage.js', 'users/nicklist.js', 'ui/wish-surface.js', 'ui/overlays.js', 'ui/administration.js', 'ui/commands.js', 'maintenance.js',
  'channel-texts/settings.js', 
  'android/signing.js', 'android/broadcast.js', 'android/native-state.js', 'android/native-positions.js', 'android/native-transport.js', 'android/failures.js', 'android/connection.js', 'android/settings-access.js', 'android/settings.js', 'android/incoming.js', 'android/publisher.js', 'android/relay.js', 'android/operation.js',
  'lifecycle.js', 'transport/events.js', 'core/composition.js', 'app.js'
];
function source(file) {
  let value = fs.readFileSync(path.join(sourceRoot, file), 'utf8');
  if (file === 'app.js') {
    value = renderUpdatePlan(value, require('../checks/lengths.cjs').runtimeFiles, readRelease(root));
  }
  assert.ok(!value.startsWith('\uFEFF'), 'UTF-8-BOM: ' + file);
  new vm.Script(value, { filename: 'server/' + file });
  return value.trimEnd() + '\n';
}
function entry() {
  const release = readRelease(root);
  return '/* MischWerk ' + release.version + ' | Build ' + release.buildNumber + ' - Einstieg. Fachlogik liegt unter server/. */\n' +
    "KnuddelsServer.execute('server/app.js');" +
    '\nvar App = MischWerkModules.createApp(MischWerkConfig);\n';
}
function buildBackend() {
  const release = readRelease(root);
  checkAppConfig(path.join(appRoot, 'app.config'), release);
  checkBackendConfig(path.join(sourceRoot, 'config.js'), release);
  for (const file of modules) {
    const target = path.join(appRoot, 'server', file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, source(file), 'utf8');
  }
  new vm.Script(entry(), { filename: 'main.js' });
  fs.writeFileSync(path.join(appRoot, 'main.js'), entry(), 'utf8');
}
function listFiles(directory, prefix = '') {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(item => {
    assert.ok(!item.isSymbolicLink(), 'Symlinks in Servermodulen nicht erlaubt');
    return item.isDirectory() ? listFiles(path.join(directory, item.name), prefix + item.name + '/') : [prefix + item.name];
  });
}
function checkBackend() {
  const release = readRelease(root);
  checkAppConfig(path.join(appRoot, 'app.config'), release);
  checkBackendConfig(path.join(sourceRoot, 'config.js'), release);
  assert.equal(fs.readFileSync(path.join(appRoot, 'main.js'), 'utf8'), entry(), 'Backend-Einstieg veraltet: build:backend ausfuehren.');
  for (const file of modules) {
    assert.equal(fs.readFileSync(path.join(appRoot, 'server', file), 'utf8'), source(file), 'Servermodul veraltet: ' + file);
  }
  assert.deepEqual(listFiles(path.join(appRoot, 'server')).sort(), [...modules].sort(), 'Fehlende oder fremde Servermodule');
  assert.deepEqual(listFiles(sourceRoot).sort(), [...modules].sort(), 'Fehlende oder ungenutzte Backend-Quellen');
}
module.exports = { modules, entry, buildBackend, checkBackend };
if (require.main === module) {
  try {
    if (process.argv.includes('--check')) { checkBackend(); console.log('Backend-Einstieg und Servermodule aktuell.'); }
    else { buildBackend(); console.log('Backend erzeugt: kurzer main.js-Einstieg, ' + modules.length + ' Servermodule.'); }
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
