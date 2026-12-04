'use strict';
// Strukturprüfung von Radio MischWerk: gemeinsame Strukturprüfung der Bereichswurzel
// (project/tools/check-area-structure.cjs) mit den Daten dieses Bereichs und dazu die fachliche
// Zuordnung der Firebase-Codebases. Stammdateien, Workflows und Pins prüft allein die Stammprüfung.
const fs = require('node:fs');
const path = require('node:path');
const { checkAreaStructure, reportAreaStructure } = require('../../tools/check-area-structure.cjs');

const ROOT = path.resolve(__dirname, '..');

// Erlaubte Einträge je Ordner; nicht aufgeführte Dateien und Ordner sind falsch abgelegt.
const LOCATIONS = [
  ['firebase', ['.firebase', 'functions', 'functions-read', 'functions-publish', 'functions-desktop', 'hosting',
    'rules-tests', 'test-support'], ['.firebaserc', 'firebase.json', 'firestore.rules',
    'firestore.indexes.json', 'storage.rules', 'storage-cors.json', 'ANDROID-RELAY-SHARED-STATE.json']],
  ['firebase/hosting', ['preview', 'public', 'templates'], []],
  ['assets', ['logos', 'icons', 'backgrounds', 'fonts', 'team', 'licenses'], ['manifest.json']],
];
const CODEBASES = ['default:functions', 'station-read:functions-read', 'knuddels-relay:functions-publish', 'desktop-admin:functions-desktop'];

function areaFindings(root = ROOT) {
  const out = [];
  for (const [relative, directories, files] of LOCATIONS) {
    const directory = path.join(root, relative);
    if (!fs.existsSync(directory)) continue;
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (relative === 'firebase' && /^firebase-debug(?:\..+)?\.log$/.test(entry.name)) continue;
      const allowed = entry.isDirectory() ? directories : files;
      if (entry.isSymbolicLink() || !allowed.includes(entry.name)) out.push(`Nicht zugeordneter Ablageort: ${relative}/${entry.name}`);
    }
  }
  const config = JSON.parse(fs.readFileSync(path.join(root, 'firebase/firebase.json'), 'utf8').replace(/^﻿/, ''));
  const actual = (config.functions || []).map(item => `${item.codebase}:${item.source}`).sort();
  if (JSON.stringify(actual) !== JSON.stringify([...CODEBASES].sort())) out.push('Firebase-Codebases weichen von der Modulzuordnung ab.');
  if (config.hosting?.public !== 'hosting/public') out.push('Hosting muss aus hosting/public ausliefern; preview bleibt getrennt.');
  return out;
}

if (require.main === module) {
  const findings = checkAreaStructure('android-radio', {
    allowedRoot: ['.gitignore', '.gradle', 'UEBERBLICK.md', 'CHANGELOG.md', 'testplan.json', 'build.gradle.kts', 'settings.gradle.kts',
      'gradle.properties', 'gradlew', 'gradlew.bat', 'local.properties', 'gradle', 'build-logic', 'app', 'wear', 'core-design',
      'core-model', 'core-playback', 'core-player-ui', 'core-player-wear-ui', 'core-relay', 'core-station', 'core-wishbox',
      'firebase', 'signing', 'tools', 'docs', 'assets'],
    required: ['UEBERBLICK.md', 'CHANGELOG.md', 'testplan.json', 'signing/release.json', 'firebase/firebase.json'],
    // Werkzeugeigene ignorierte Orte: Gradle-Projektcaches, lokale SDK- und Firebase-Clientkonfiguration,
    // Paketabhängigkeiten und der nicht versionierte Knuddels-Zugang der Homepage.
    allowedIgnored: ['.gradle/', 'local.properties', 'app/google-services.json', 'build-logic/.gradle/', 'build-logic/.kotlin/',
      'firebase/.firebase/', 'firebase/hosting/public/knuddelsAccess.txt', 'tools/node_modules/', 'tools/__pycache__/',
      'firebase/functions/node_modules/', 'firebase/functions-read/node_modules/', 'firebase/functions-publish/node_modules/',
      'firebase/functions-desktop/node_modules/'],
  });
  reportAreaStructure('android-radio', [...findings, ...areaFindings()]);
}

module.exports = { areaFindings };
