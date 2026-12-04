'use strict';
// Gemeinsamer Versionstor-Vertrag der Knuddels-UserApps am echten AppRunner der Emulator-Laufzeit.
// Die App läuft aus einer Kopie ihres gebauten Stands; nur die drei nativen Updateaktionen werden modelliert.
// Geprüft wird: gleiche Version sperrt auch bei höherem Build, ein Teilupload wird abgelehnt, ein vollständiger
// Versionswechsel wird genau einmal angefordert und der laufende Stand bleibt unverändert.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { areaPaths, removeBuildPath, tempDir } = require('./paths.cjs');
const { emulatorRoot } = require('../userapp-paths.cjs');

const REQUIRED = ['area', 'appName', 'descriptors', 'probe', 'runningVersion', 'runningBuild', 'requiredFile'];

// Optionen (App-Adapter):
//   area            Bereichsname; Kopie und Datenordner entstehen unter build/<bereich>/test-temp/
//   dist            gebauter Stand, Standard build/<bereich>/dist
//   appName, channelName, appConfig   Startkonfiguration des AppRunner
//   privilege       Recht des anfordernden Nutzers: 'isAppManager' (Standard) oder 'isChannelModerator'
//   command         Chatbefehl der Anforderung, Standard 'update'
//   descriptors     erzeugte Metadatenproben relativ zum Stand; jede ruft <probe>(wert) mit version und buildNumber auf
//   probe           Name der globalen Probefunktion
//   runningVersion, runningBuild   Ausdrücke für den laufenden Stand im App-Kontext, etwa 'OM.version'
//   requiredFile    Datei des Stands, deren Fehlen einen Teilupload darstellt
//   partialUploadError  optional: erwartete Fehlerprotokollzeile beim Teilupload
//   prepare         optional: ({ runner, context, appDir }) => void für appspezifische Plattformmodelle
//   root, emulatorRoot  optional für Werkzeugtests
function checkVersionGate(options) {
  const missing = REQUIRED.filter(key => options[key] === undefined);
  if (missing.length) throw new Error(`Versionstor-Adapter unvollständig: ${missing.join(', ')}`);
  const paths = areaPaths(options.area, options.root ? { root: options.root } : {});
  const { AppRunner } = require(path.join(options.emulatorRoot ?? emulatorRoot, 'runtime', 'appRunner'));
  const dist = options.dist ?? paths.distRoot;
  assert.ok(fs.existsSync(dist), `Gebauter Stand fehlt: ${dist} (vorher bauen).`);
  const temporary = tempDir(options.area, { prefix: 'versionstor-', root: options.root });
  const appDir = path.join(temporary, 'app');
  fs.cpSync(dist, appDir, { recursive: true });
  const runner = new AppRunner(appDir, { appName: options.appName, channelName: options.channelName, ...options.appConfig },
    { persistenceRoot: path.join(temporary, 'data') });
  const errors = [], updates = [], messages = [];
  let fileChecks = 0, cacheInvalidations = 0;
  runner.setEventHandler(new Proxy({}, { get: (_, event) => (...args) => {
    if (event === 'onLog' && args[0] === 'error') errors.push(args[1]);
    if (event === 'onPrivateMessage') messages.push(args[2]);
  } }));
  try {
    runner.start();
    runner.userJoin('UpdatePruefung', 'Male', 25, false, 'Browser', true);
    const user = runner.onlineUsers.get('UpdatePruefung'), context = runner.vmContext;
    user[options.privilege ?? 'isAppManager'] = () => true;
    context.recordUpdateFileCheck = () => { fileChecks++; };
    context.recordUpdateCache = () => { cacheInvalidations++; };
    context.recordUpdateRequest = () => { updates.push(true); };
    vm.runInContext(`KnuddelsServer.getAppAccess = function() {
      return { getOwnInstance: function() { return { getRootInstance: function() { return {
        updateAppFiles: function() { recordUpdateFileCheck(); return [${JSON.stringify(options.descriptors[0])}]; },
        invalidateClientCache: function() { recordUpdateCache(); },
        updateApp: function() { recordUpdateRequest(); return 1; }
      }; } }; } };
    };`, context);
    options.prepare?.({ runner, context, appDir });
    // Erzeugte Proben lesen und nur deren Zielversion ändern; alle übrigen Dateien bleiben der echte Stand.
    const probes = options.descriptors.map(relative => {
      const file = path.join(appDir, relative);
      let value;
      vm.runInNewContext(fs.readFileSync(file, 'utf8'), { [options.probe]: result => { value = JSON.parse(JSON.stringify(result)); } });
      assert.ok(value, `${relative} ruft ${options.probe} nicht auf.`);
      return { file, value };
    });
    const stage = (version, buildNumber) => {
      for (const { file, value } of probes) {
        value.version = version; value.buildNumber = buildNumber;
        fs.writeFileSync(file, `if (typeof ${options.probe} === "function") { ${options.probe}(${JSON.stringify(value)}); }\n`);
      }
    };
    const runningVersion = vm.runInContext(options.runningVersion, context), runningBuild = vm.runInContext(options.runningBuild, context);
    const [major, minor] = String(runningVersion).split('.');
    const nextVersion = `${major}.${Number(minor) + 1}`;
    const state = () => JSON.stringify({ messages, errors, fileChecks, cacheInvalidations });
    const request = () => runner.appInstance.chatCommands[options.command ?? 'update'](user);

    stage(runningVersion, runningBuild + 1); request();
    assert.equal(updates.length, 0, `Gleiche Version mit höherem Build darf kein Update anfordern: ${state()}`);
    stage(nextVersion, runningBuild + 1);
    const required = path.join(appDir, options.requiredFile);
    fs.renameSync(required, `${required}.fehlt`); request();
    assert.equal(updates.length, 0, `Teilupload darf kein Update anfordern: ${state()}`);
    if (options.partialUploadError) {
      assert.equal(errors.length, 1, state()); assert.match(errors[0], options.partialUploadError); errors.length = 0;
    }
    fs.renameSync(`${required}.fehlt`, required);
    request();
    assert.equal(updates.length, 1, `Vollständiger Versionswechsel muss genau ein Update anfordern: ${state()}`);
    assert.equal(cacheInvalidations, 1);
    const before = fileChecks; request();
    assert.equal(updates.length, 1, 'Ein zweites Update darf nicht angefordert werden.');
    assert.equal(fileChecks, before, 'Nach der Anforderung findet kein weiterer Dateiabgleich statt.');
    assert.equal(vm.runInContext(options.runningVersion, context), runningVersion);
    assert.equal(vm.runInContext(options.runningBuild, context), runningBuild);
    assert.equal(vm.runInContext(options.probe, context), null, 'Die temporäre Probe muss zurückgesetzt sein.');
    assert.deepEqual(errors, []);
  } finally {
    runner.shutdown();
    removeBuildPath(options.area, temporary, options.root ? { root: options.root } : {});
  }
}

// Registriert den Vertrag als node:test-Fall (Stufe 1 der jeweiligen UserApp).
function defineVersionGateTest(options) {
  const { test } = require('node:test');
  test(`${options.appName}: Versionstor sperrt gleiche Version und Teilupload und fordert einen Wechsel genau einmal an`, () => checkVersionGate(options));
}

module.exports = { checkVersionGate, defineVersionGateTest };
