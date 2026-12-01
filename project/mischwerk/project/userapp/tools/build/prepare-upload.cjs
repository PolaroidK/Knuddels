// Lokale Bereitstellung im festgelegten Uploadordner. Keine ZIP, Netzwerkverbindung oder Veröffentlichung.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { buildBackend, modules } = require('./backend.cjs');
const { runtimeFiles, isBinary, checkText, checkRuntime } = require('../checks/lengths.cjs');
const { manifestGroups, serializeManifest } = require('../lib/upload-manifests.cjs');
const { resolveUploadLocation } = require('../lib/upload-path.cjs');
const { readRelease, checkAppConfig } = require('../lib/release-identity.cjs');
const { renderUpdatePlan } = require('../lib/update-plan.cjs');
const root = path.resolve(__dirname, '../..');
const { frontendFiles } = require('../lib/frontend-files.cjs');
const digest = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').toUpperCase();
// Ausschließlich Auslieferung: vollständige Quellmodule in unveränderter Reihenfolge bündeln.
// Jeweils den ersten Modulpfad weiterverwenden; vollständig enthaltene Einzeldateien nicht zusätzlich ausliefern.
function createDelivery(project = root) {
  const delivery = new Map(), omitted = new Set();
  const backend = file => fs.readFileSync(path.join(project, 'app/server', file), 'utf8');
  const composition = backend('app.js');
  const imports = [...composition.matchAll(/^KnuddelsServer\.execute\('server\/([^']+)'\);\r?\n/gm)];
  assert.deepEqual(imports.map(match => match[1]), modules.filter(file => file !== 'app.js'),
    'Backend-Ladereihenfolge stimmt nicht mit dem Modulinventar überein');
  let serverGroup = [];
  function flushServer() {
    if (serverGroup.length > 1) {
      delivery.set('server/' + serverGroup[0], Buffer.from(serverGroup.map(backend).join('\n;\n')));
      for (const file of serverGroup.slice(1)) omitted.add('server/' + file);
    }
    serverGroup = [];
  }
  for (const match of imports) {
    const file = match[1];
    // Konfiguration und Composition Root bleiben eigenständige Module.
    if (['config.js', 'core/composition.js'].includes(file)) { flushServer(); continue; }
    const candidate = [...serverGroup, file].map(backend).join('\n;\n');
    if (serverGroup.length && (candidate.length >= 9500 ||
      path.posix.dirname(file) !== path.posix.dirname(serverGroup[0]))) flushServer();
    serverGroup.push(file);
  }
  flushServer();
  delivery.set('server/app.js', Buffer.from(composition.replace(
    /^KnuddelsServer\.execute\('server\/([^']+)'\);\r?\n/gm,
    (line, file) => omitted.has('server/' + file) ? '' : line)));
  const read = file => fs.readFileSync(path.join(project, 'app/www', file), 'utf8');
  const plans = {};
  for (const view of ['radio','wishes','team','schedule']) {
    const scripts = [], styles = [];
    const document = { readyState:'loading', addEventListener() {}, documentElement:{ getAttribute:() => view, setAttribute() {} } };
    const scope = { document, window:{}, setTimeout() {}, Client:{ pageData:{view},
      includeJS:file => scripts.push(file), includeCSS:file => styles.push(file) } };
    vm.runInNewContext(read('index.html').match(/<script>([\s\S]*?)<\/script>/)[1], scope);
    vm.runInNewContext(read('js/start.js'), scope);
    plans[view] = { scripts, styles };
  }
  const skipped = { scripts:[], styles:[] };
  for (const [type, extension] of [['scripts','.js'],['styles','.css']]) {
    const files = frontendFiles.filter(file => file.endsWith(extension) && file !== 'js/start.js');
    const membership = file => Object.keys(plans).filter(view => plans[view][type].includes(file)).join(' ');
    let group = [];
    const separator = type === 'scripts' ? '\n;\n' : '\n';
    function flush() {
      if (group.length > 1) {
        delivery.set('www/' + group[0], Buffer.from(group.map(read).join(separator)));
        skipped[type].push(...group.slice(1));
      }
      group = [];
    }
    for (const file of files) {
      const candidate = [...group,file].map(read).join(separator);
      if (group.length && (path.posix.dirname(group[0]) !== path.posix.dirname(file) ||
        membership(group[0]) !== membership(file) || candidate.length >= 9500)) flush();
      group.push(file);
    }
    flush();
  }
  const start = read('js/start.js');
  assert.ok(start.includes('loadPlan.forEach(function (module) {'), 'JS-Ladeplan für Bündel nicht gefunden');
  delivery.set('www/js/start.js', Buffer.from(start.replace('loadPlan.forEach(function (module) {',
    'loadPlan.filter(function (module) { return ' + JSON.stringify(skipped.scripts) +
    ".indexOf('js/' + module[1]) === -1; }).forEach(function (module) {")));
  const html = read('index.html');
  const filter = 'styles.filter(styleApplies)';
  assert.ok(html.includes(filter), 'CSS-Ladeplan für Bündel nicht gefunden');
  delivery.set('www/index.html', Buffer.from(html.replace(filter,
    filter + '.filter(function (file) { return ' + JSON.stringify(skipped.styles) + '.indexOf(file) === -1; })')));
  for (const [file, bytes] of delivery) {
    assert.ok(bytes.toString('utf8').length < 9500, 'Auslieferungsbündel zu groß: ' + file);
    if (file.endsWith('.js')) new vm.Script(bytes.toString('utf8'), { filename:file });
  }
  for (const file of [...skipped.scripts, ...skipped.styles]) omitted.add('www/' + file);
  const result = new Map(runtimeFiles.filter(file => !omitted.has(file)).map(file =>
    [file, delivery.get(file) || fs.readFileSync(path.join(project, 'app', file))]));
  const plan = renderUpdatePlan(result.get('server/app.js').toString('utf8'), [...result.keys()], readRelease(project));
  assert.ok(plan.length < 9500, 'Server-Ladeplan mit Dateiprüfung überschreitet Zeichengrenze');
  new vm.Script(plan, { filename:'server/app.js' });
  result.set('server/app.js', Buffer.from(plan));
  return result;
}
function properties(text) {
  const data = {};
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || /^\s*[#!]/.test(line)) { continue; }
    const match = line.match(/^\s*([^=\s]+)\s*=\s*(.*?)\s*$/);
    assert.ok(match, 'Ungültige app.config-Zeile');
    assert.ok(!(match[1] in data), 'Doppelter app.config-Key'); data[match[1]] = match[2];
  }
  return data;
}
function nodeTestFiles() {
  // Eine einzige Testliste: das Skript "test" in package.json.
  const script = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).scripts.test;
  const files = script.split(' ').filter(part => /^tests\/node\/[\w.-]+\.test\.cjs$/.test(part));
  assert.ok(files.length > 0, 'Keine Node-Tests im Skript test');
  return files;
}
function build() {
  buildBackend();
  for (const args of [['--test', ...nodeTestFiles()], ['tools/checks/project.cjs'], ['tools/checks/rhino.cjs']]) {
    const result = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit', windowsHide: true });
    assert.equal(result.status, 0, 'Prüfung fehlgeschlagen; Uploadordner nicht aktualisiert.');
  }
  const live = JSON.parse(fs.readFileSync(path.join(root, 'deployment/live.json'), 'utf8'));
  const appRoot = path.join(root, 'app');
  const config = properties(fs.readFileSync(path.join(appRoot, 'app.config'), 'utf8'));
  const { version, buildNumber } = readRelease(root);
  checkAppConfig(path.join(appRoot, 'app.config'), { version, buildNumber });
  assert.match(version, /^\d+\.\d+\.\d+$/);
  assert.match(live.appKey, /^[A-Za-z][A-Za-z0-9_-]*$/);
  assert.equal(config.appName, 'MischWerk'); assert.equal(config.appVersion, version);
  assert.equal(config['appDeveloper.knuddelsDE'], live.developerNick);
  assert.equal(config.autoUpdate, 'false');
  assert.ok(Object.entries(config).some(([key, value]) => key.startsWith('mayBeInstalledBy.') && value === live.ownerNick + '.knuddelsDE'));
  assert.equal(live.environment, 'live');
  // LIVE nutzt hier nachweislich ebenfalls das App-ID-Präfix knuddelsDEV.
  // Maßgeblich: tatsächliche Appverwaltung; nicht vom FTP-Host ableiten.
  assert.equal(live.serverId, 'knuddelsDEV'); assert.equal(live.ftp.host, 'appupload.knuddels.de');
  assert.equal(live.ftp.security, 'explicit-tls'); assert.equal(live.ftp.username, live.developerId);
  assert.equal(live.appId, live.serverId + '.' + live.developerId + '.' + live.appKey);
  assert.equal(live.installId, live.developerId + '.' + live.appKey);
  new vm.Script(fs.readFileSync(path.join(appRoot, 'main.js'), 'utf8'), { filename: 'main.js' });
  checkRuntime(appRoot);
  const location = resolveUploadLocation(live.localUploadRoot, live.appKey);
  if (process.argv.includes('--approve')) {
    assert.ok(location.direct, 'Freigabe erfordert einen persönlichen direkten Uploadordner');
  }
  const uploadRoot = location.root, upload = location.directory;
  const installation = path.join(root, 'deployment', 'manifests');
  const manifestFolders = location.direct ? [installation] :
    [...new Set([installation, path.join(path.dirname(uploadRoot), 'PROJEKT', 'deployment', 'manifests')])];
  const delivery = createDelivery();
  const include = [...delivery.keys()];
  for (const folder of manifestFolders) { fs.mkdirSync(folder, { recursive: true }); }
  fs.mkdirSync(uploadRoot, { recursive: true });
  if (!location.direct) {
    assert.ok(fs.readdirSync(uploadRoot).every(name => name === live.appKey), 'Fremde Dateien neben dem Uploadziel');
  }
  fs.mkdirSync(upload, { recursive: true });
  for (const file of include) {
    const input = path.join(appRoot, file); const output = path.join(upload, file);
    if (!isBinary(file)) { assert.ok(!fs.readFileSync(input).subarray(0, 3).equals(Buffer.from([239,187,191])), 'UTF-8-BOM in ' + file); }
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, delivery.get(file));
    assert.ok(fs.readFileSync(output).equals(delivery.get(file)));
  }
  // Nur bekannte gebündelte oder ausdrücklich entfernte Dateien aus älteren Paketen bereinigen.
  const retiredSchedule = ['calendar','markup','controller','editor','view','pages','window'].map(name => 'www/js/schedule/' + name + '.js')
    .concat(['www/css/schedule/schedule.css','www/css/schedule/schedule-options.css']);
  const retiredStudio = ['server/radio/handover.js','server/radio/show.js','server/radio/ticker-command.js','server/radio/pin-work.js','server/radio/pin.js','server/website/access.js','server/website/commands.js','server/android/receipts.js','server/android/studio-wishes.js','server/android/wish-control.js','server/android/wish-commands.js','server/android/projection.js','server/android/commands.js','server/schedule/broadcasts.js','server/wishes/website.js','www/js/studio/controls.js','www/js/studio/handover-markup.js','www/js/studio/handover.js','www/js/studio/markup.js','www/js/studio/queue-actions.js','www/js/studio/queue.js','www/js/studio/reader.js','www/js/studio/window.js','www/js/studio/workspace.js','www/css/studio/handover.css','www/css/studio/responsive.css','www/css/studio/studio-queue.css','www/css/studio/studio.css',"www/js/studio/pages.js","server/radio/pin-access.js","www/js/studio/login.js","www/js/history/controller.js","www/js/history/data.js","www/js/history/view.js","www/js/studio/ticker.js","www/css/history/history.css","www/css/studio/ticker.css"];
  const retiredRadio = ['www/img/welcome/banner.png','server/core/playback-evidence.js','www/js/radio/diagnostics.js',
    'www/js/radio/dancers.js','www/img/knuddel-figur-gelb.png',
    'server/radio/curtain.js','www/js/radio/curtain.js','www/js/radio/curtain-markup.js',
    'www/css/radio/curtain.css','www/img/curtain-velvet.png','www/audio/werbung.mp3','www/js/wishes/tracking.js'];
  const retiredXmas = ['bow','bulb','bulb-lit','corner-pinecone','fir','gear','pinecone',
    'snow-bottom-left','snow-bottom-right','snow-top-left','snow-top-right','star',
    'fassung','funkeln','goldring-an','goldring','kabel-fein','kabel-rundung','kabel-senkrecht','kugel','lampe-an','lampe-aus',
    'rahmen-oben-links','rahmen-oben-rechts','rahmen-senkrecht','rahmen-unten-links','rahmen-unten-rechts','rahmen-waagerecht',
    'schein','schnee-mitte-oben','schnee-mitte-unten','schnee-oben-links','schnee-oben-rechts',
    'schnee-unten-links','schnee-unten-rechts','tanne-links','tanne-rechts','unterer-tannenschmuck','zahnrad','zapfen-garnitur',
    'player-knuddels-an','player-knuddels-aus','player-kompakt-an','player-kompakt-aus','player-kranz','zierlinie','birne-aus','birne-an','bulb-aus','bulb-an','player-kranz-kugeln','play-inlay']
    .map(name => 'www/img/xmas-' + name + '.png')
    .concat(['www/img/xmas-player-knuddels-lichter.json','www/img/xmas-player.json','www/js/radio/xmas-reader.js',
      'www/css/radio/xmas-desktop.css']);
  const retiredFonts = ['www/fonts/inter-latin.woff2', 'www/fonts/OFL.txt', 'www/fonts/bcrypt-LICENSE.txt',
    'server/core/pin-constants-1.js', 'server/core/pin-constants-2.js', 'server/core/pin-bcrypt.js',
    'server/wishes/migration.js', 'server/wishes/migration-transport.js', 'server/android/diagnostics.js',
    'server/android/verification.js', 'www/relay-settings.html', 'server/website/public.js', 'server/website/transport.js',
    'server/core/relay-results.js', 'server/schedule/programme.js', 'server/schedule/commands.js', 'server/schedule/relay.js',
    'server/schedule/overview.js'];
  for (const file of [...runtimeFiles.filter(file => !delivery.has(file)), ...retiredSchedule, ...retiredStudio, ...retiredRadio, ...retiredXmas, ...retiredFonts]) {
    const target = path.resolve(upload, file);
    assert.ok(target.startsWith(path.resolve(upload) + path.sep), 'Bündelbestandteil außerhalb des Uploadziels');
    if (!delivery.has(file) && fs.existsSync(target)) { fs.unlinkSync(target); }
    let folder = path.dirname(target);
    while (folder !== path.resolve(upload) && fs.existsSync(folder) && fs.readdirSync(folder).length === 0) {
      fs.rmdirSync(folder); folder = path.dirname(folder);
    }
  }
  checkRuntime(upload, include);
  const { createHarness } = require('../../tests/support/knuddels.cjs');
  const h = createHarness();
  const probeUser = h.user(1, 'Lokale Paketpruefung', 'owner');
  const stationConfigured = h.state(probeUser, h.open(probeUser)).station.configured;
  const manifest = {
    environment: live.environment, appId: live.appId, installId: live.installId,
    channel: live.channelName, version, buildNumber, remotePath: live.ftp.remoteRoot + '/' + live.appKey,
    stationConfigured, ftpHost: live.ftp.host, ftpUser: live.ftp.username,
    delivery: 'upload-directory', bundled:true, localUploadRoot: uploadRoot, fileCount: include.length, fileManifests: []
  };
  if (location.direct) { manifest.localUploadDirectory = upload; }
  // Getrennte, vollständige Dateinachweise für Server und Oberfläche statt eines übergroßen JSON.
  for (const [name, files] of Object.entries(manifestGroups(include, isBinary))) {
    const file = path.join(installation, name);
    const content = { version, buildNumber, files: files.map(relative => ({ path: live.appKey + '/' + relative,
      bytes: fs.statSync(path.join(upload, relative)).size, sha256: digest(path.join(upload, relative)) })) };
    fs.writeFileSync(file, serializeManifest(name, content), 'utf8');
    checkText(file);
    manifest.fileManifests.push({ path: name, fileCount: files.length, bytes: fs.statSync(file).size, sha256: digest(file) });
  }
  fs.writeFileSync(path.join(installation, 'manifest-live.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  checkText(path.join(installation, 'manifest-live.json'));
  // Beim Standardziel Dateinachweise auch neben dem Desktop-Upload bereitstellen.
  for (const folder of manifestFolders.filter(folder => folder !== installation)) {
    for (const name of ['manifest-live.json', ...manifest.fileManifests.map(item => item.path)]) {
      fs.copyFileSync(path.join(installation, name), path.join(folder, name));
    }
  }
  const { checkUpload } = require('../checks/upload.cjs');
  for (const folder of manifestFolders) { checkUpload({ manifestFolder: folder }); }
  const rhino = spawnSync(process.execPath, ['tools/checks/rhino.cjs'], { cwd:root, stdio:'inherit',
    windowsHide:true, env:{ ...process.env, MISCHWERK_TEST_UPLOAD:upload } });
  assert.equal(rhino.status, 0, 'Rhino-Prüfung des tatsächlichen Uploadpakets fehlgeschlagen.');
  let approvalFile;
  if (process.argv.includes('--approve')) {
    checkUpload();
    approvalFile = require('../lib/upload-approval.cjs').writeUploadApproval(upload,
      {appName:config.appName,version,buildNumber}, delivery, location.approvalAppVersion || version);
  }
  console.log(JSON.stringify({ version, buildNumber, appId: live.appId, remotePath: manifest.remotePath, uploadRoot,
    upload, approvalFile, fileCount: include.length, stationConfigured: manifest.stationConfigured }, null, 2));
}
module.exports = { properties, createDelivery };
if (require.main === module) { try { build(); } catch (error) { console.error('Upload-Bereitstellung: ' + error.message); process.exitCode = 1; } }
