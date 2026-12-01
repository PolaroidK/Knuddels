const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

// Die Stamm-AGENTS.md verweist auf die führenden Zuständigkeiten in agent-rules.json.
const locations = [
  ['project', ['.idea', '.gradle', 'android', 'wear', 'core', 'data', 'feature', 'firebase', 'gradle', 'signing', 'tools', 'docs', 'assets', 'build-logic'],
    ['build.gradle.kts', 'settings.gradle.kts', 'gradle.properties', 'gradlew', 'gradlew.bat',
      'local.properties', 'keystore.properties', 'keystore.properties.example', 'release-export.properties', 'FIREBASE_ANDROID_SETUP.md']],
  ['project/firebase', ['.firebase', 'functions', 'functions-read', 'functions-publish', 'functions-desktop', 'hosting',
    'rules-tests', 'test-support'], ['.firebaserc', 'firebase.json', 'firestore.rules',
      'firestore.indexes.json', 'storage.rules', 'storage-cors.json', 'ANDROID-RELAY-SHARED-STATE.json', 'LIVE-STUDIO-WUNSCHWEITERLEITUNG.md']],
  ['project/firebase/hosting', ['preview', 'public', 'templates'], ['HOSTING.md']],
  ['project/assets', ['logos', 'icons', 'backgrounds', 'fonts', 'team', 'licenses'], ['manifest.json', 'ASSETS.md']],
];

function checkStructure(root) {
  const problems = [];
  const repository = path.resolve(root, '../..');
  const names = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'],
    { cwd: repository, encoding: 'utf8' }).split('\0').filter(Boolean);
  const entries = [...new Set(names.filter(name => /(^|\/)(README|AGENTS(?:\.override)?)\.md$/i.test(name)))].sort();
  if (entries.join(',') !== 'AGENTS.md,README.md') problems.push('README und AGENTS.md müssen eindeutige Stammeinstiege sein.');
  for (const [relative, directories, files] of locations) {
    const directory = path.join(root, relative);
    if (!fs.existsSync(directory)) continue;
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (relative === 'project/firebase' && /^firebase-debug(?:\..+)?\.log$/.test(entry.name)) continue;
      const allowed = entry.isDirectory() ? directories : files;
      if (entry.isSymbolicLink() || !allowed.includes(entry.name)) {
        problems.push(`Nicht zugeordneter Ablageort: ${path.posix.join(relative, entry.name)}`);
      }
    }
  }
  const configPath = path.join(root, 'project/firebase/firebase.json');
  if (fs.existsSync(configPath)) {
    const config = JSON.parse(fs.readFileSync(configPath, 'utf8').replace(/^\uFEFF/, ''));
    const actual = (config.functions || []).map(item => `${item.codebase}:${item.source}`).sort();
    const expected = ['default:functions', 'station-read:functions-read', 'knuddels-relay:functions-publish', 'desktop-admin:functions-desktop'].sort();
    if (JSON.stringify(actual) !== JSON.stringify(expected)) problems.push('Firebase-Codebases weichen von der Modulzuordnung ab.');
    if (config.hosting?.public !== 'hosting/public') problems.push('Hosting muss aus hosting/public ausliefern; preview bleibt getrennt.');
  }
  return problems;
}

if (require.main === module) {
  const root = path.resolve(__dirname, '../..');
  const problems = checkStructure(root);
  const ignored = execFileSync('git', ['ls-files', '-ci', '--exclude-standard', '-z'], { cwd: root, encoding: 'utf8' });
  for (const file of ignored.split('\0').filter(Boolean)) problems.push(`Ignorierte Datei im Git-Index: ${file}`);
  if (problems.length) {
    console.error(problems.join('\n'));
    process.exitCode = 1;
  } else {
    console.log('Stammstruktur, Projektzuordnung, Firebase-Codebases und Git-Ausschlüsse geprüft.');
  }
}

module.exports = { checkStructure };
