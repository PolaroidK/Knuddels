'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const layout = require('./project-layout');
const root = layout.areaRoot;
const backendRoot = layout.backendSource;
const clientRoot = layout.clientSource;
const testRoot = path.join(layout.projectRoot, 'tests');
const apiDirectory = layout.apiReferenceRoot;
const emulatorDirectory = layout.emulatorRoot;

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}
function relative(file) {
  const normalized = path.resolve(file);
  if (normalized === path.join(backendRoot, 'config.js')) return 'config.js';
  if (normalized === path.join(backendRoot, 'main.js')) return 'main.js';
  if (normalized.startsWith(path.join(backendRoot, 'application', 'use-cases') + path.sep)) {
    return `server/use-cases/${path.relative(path.join(backendRoot, 'application', 'use-cases'), normalized).replace(/\\/g, '/')}`;
  }
  if (normalized.startsWith(path.join(backendRoot, 'application', 'services') + path.sep)) {
    return `server/services/${path.relative(path.join(backendRoot, 'application', 'services'), normalized).replace(/\\/g, '/')}`;
  }
  if (normalized.startsWith(backendRoot + path.sep)) {
    return `server/${path.relative(backendRoot, normalized).replace(/\\/g, '/')}`;
  }
  if (normalized.startsWith(clientRoot + path.sep)) {
    return `www/${path.relative(clientRoot, normalized).replace(/\\/g, '/')}`;
  }
  return path.relative(root, normalized).replace(/\\/g, '/');
}
function source(file) { return fs.readFileSync(file, 'utf8'); }
function assertAbsent(file, expressions, reason) {
  const text = source(file);
  expressions.forEach(expression => assert(!expression.test(text), `${relative(file)}: ${reason} (${expression})`));
}

// Bereichsregel „Größen- und Komplexitätsgrenzen“: Nur die 9.500-Zeichen-Grenze ist eine harte Auslieferungsschranke.
// Die "ca."-Richtwerte (Bootstrap-/Registrygröße) dürfen Build oder Merge nicht blockieren
// und werden deshalb ausschließlich als Hinweis gesammelt.
const advisories = [];
function adviseSizeLimit(file, limit, reason) {
  const length = source(file).length;
  if (length > limit) advisories.push(`${relative(file)}: ${reason} (${length}/${limit} Zeichen)`);
}
function reportAdvisories() {
  if (!advisories.length) return;
  console.log(`Hinweise zu Richtwerten (kein Blocker, Bereichsregel Größen- und Komplexitätsgrenzen):\n  - ${advisories.join('\n  - ')}`);
}

const delivered = [path.join(backendRoot, 'main.js'), path.join(backendRoot, 'config.js')]
  .concat(walk(backendRoot), walk(clientRoot))
  .filter(file => /\.(?:js|html|css)$/i.test(file));
delivered.forEach(file => assert(source(file).length <= 9500, `${relative(file)} überschreitet 9.500 Zeichen.`));
adviseSizeLimit(path.join(backendRoot, 'main.js'), 4000, 'Composition Root über dem Richtwert');

const forbiddenNames = new Set(['core.js', 'data.js', 'actions.js', 'helpers.js', 'utils.js', 'manager.js', 'service.js', 'panel.js', 'common.js']);
delivered.forEach(file => assert(!forbiddenNames.has(path.basename(file).toLowerCase()), `${relative(file)} verwendet einen verbotenen Sammelnamen.`));

const main = source(path.join(backendRoot, 'main.js'));
const manifestFiles = ['foundation-module-manifest.js', 'application-module-manifest.js'].map(name => path.join(backendRoot, 'composition', name));
const manifest = manifestFiles.map(source).join('\n');
assertAbsent(path.join(backendRoot, 'main.js'), [/App\._[A-Za-z0-9]+\s*=\s*function/, /App\.on[A-Za-z]+\s*=/, /HTMLFile|AppContent|Persistence|sendEvent|JSON\.stringify/], 'Composition Root enthält Fach-, UI-, Persistenz- oder Transportlogik');
manifestFiles.forEach(file => adviseSizeLimit(file, 4000, 'Registry über dem Richtwert'));
manifestFiles.forEach(file => assertAbsent(file, [/\bfunction\b/, /App\._[A-Za-z0-9]+\s*=\s*function/, /KnuddelsServer|HTMLFile|AppContent/], 'Modulmanifest enthält ausführbare Fachlogik'));
const serverFiles = walk(backendRoot).filter(file => file.endsWith('.js') &&
  !['main.js', 'config.js'].includes(path.basename(file)) && !manifestFiles.includes(file));
serverFiles.filter(file => !manifestFiles.includes(file)).forEach(file => assert(manifest.includes(`'${relative(file)}'`), `${relative(file)} ist nicht explizit im Modulmanifest verdrahtet.`));
serverFiles.filter(file => !relative(file).startsWith('server/composition/')).forEach(file => {
  assertAbsent(file, [/App\._[A-Za-z0-9]+\s*\(/], 'Modul ruft eine versteckte globale App-Abhängigkeit direkt auf');
  const functions = [...source(file).matchAll(/App\.(_?[A-Za-z0-9]+)\s*=\s*function\s*\(([^)]*)\)/g)];
  functions.forEach(match => {
    const count = match[2].split(',').map(item => item.trim()).filter(Boolean).length;
    assert(count < 4 || match[1] === 'onEventReceived', `${relative(file)}: ${match[1]} benötigt ab vier Parametern ein Optionsobjekt.`);
  });
});

walk(path.join(backendRoot, 'application', 'use-cases')).filter(file => file.endsWith('.js')).forEach(file => {
  const definitions = source(file).match(/App\._[A-Za-z0-9]+\s*=\s*function/g) || [];
  assert.strictEqual(definitions.length, 1, `${relative(file)} muss genau einen Use-Case definieren.`);
  assertAbsent(file, [/_sendSessionEvent/, /_sendPublicMessage/, /_refreshOpenMichaseckeHubs/, /_externalChatLink/, /HTMLFile/, /AppContent/, /KnuddelsServer/, /sendPrivateMessage\s*\(/], 'Use-Case enthält Transport- oder Plattformlogik');
  const testFile = path.join(testRoot, 'backend', 'use-cases', `${path.basename(file, '.js')}.test.js`);
  assert(fs.existsSync(testFile), `${relative(file)} besitzt keinen spiegelnden gezielten Use-Case-Test.`);
});
walk(path.join(backendRoot, 'domain')).filter(file => file.endsWith('.js')).forEach(file => {
  assertAbsent(file, [/KnuddelsServer/, /HTMLFile/, /AppContent/, /Persistence/, /sendEvent\s*\(/, /_(?:get|set)(?:App|User)Object/, /_getProfile/, /getPersistence|getUserId|getNick/], 'Domain enthält technische API oder Repositoryzugriff');
});
walk(path.join(backendRoot, 'projections')).filter(file => file.endsWith('.js')).forEach(file => {
  assertAbsent(file, [/_sendSessionEvent/, /sendPrivateMessage\s*\(/, /sendPublicMessage\s*\(/, /HTMLFile/, /AppContent/, /KnuddelsServer/, /getPersistence\s*\(/, /_(?:get|set)AppObject\s*\(/, /_(?:get|set)UserObject\s*\(/, /_getGuestbook\s*\(/, /_getProfile\s*\(/], 'Projektion enthält Transport, Persistenz oder Plattformzugriff');
});
walk(path.join(backendRoot, 'repositories')).filter(file => file.endsWith('.js')).forEach(file => {
  assertAbsent(file, [/_sendSessionEvent/, /sendPrivateMessage\s*\(/, /sendPublicMessage\s*\(/, /HTMLFile/, /AppContent/, /panelPayloadLimit|chatMessageLimit/], 'Repository enthält Transport oder UI');
});

const dependencyFiles = walk(path.join(backendRoot, 'composition')).filter(file => /-dependencies\.js$/.test(file));
const dependencyContext = { App: { dependencyDeclarations: {} } };
dependencyFiles.forEach(file => vm.runInNewContext(source(file), dependencyContext, { filename: relative(file) }));
const declarations = dependencyContext.App.dependencyDeclarations, methodDefinitions = {};
serverFiles.filter(file => !relative(file).startsWith('server/composition/')).forEach(file => {
  const text = source(file), matches = [...text.matchAll(/App\.(_?[A-Za-z0-9]+)\s*=\s*function/g)];
  matches.forEach((match, index) => {
    const body = text.slice(match.index, index + 1 < matches.length ? matches[index + 1].index : text.length);
    methodDefinitions[match[1]] = {
      file,
      layer: relative(file).split('/')[1],
      dependencies: [...new Set([...body.matchAll(/(?:this|self)\.(_?[A-Za-z0-9]+)/g)].map(item => item[1]))]
    };
  });
});
const dynamicDependencies = {
  _dispatchClientEvent: Object.values(vm.runInNewContext(`${source(path.join(backendRoot, 'controllers', 'client-event-registry.js'))}; App.clientEventHandlers`, { App: {} })).map(route => route.useCase),
  _loadPanelView: Object.values(vm.runInNewContext(`${source(path.join(backendRoot, 'controllers', 'panel-view-loader-registry.js'))}; App.panelViewLoaders`, { App: {} }))
};
Object.keys(methodDefinitions).forEach(name => {
  const actual = methodDefinitions[name].dependencies;
  if (!actual.length) return;
  assert(declarations[name], `${relative(methodDefinitions[name].file)}: Abhängigkeiten von ${name} sind nicht deklariert.`);
  actual.forEach(dependency => assert(declarations[name].includes(dependency), `${name}: ${dependency} fehlt in der expliziten Verdrahtung.`));
});
Object.keys(declarations).forEach(name => assert(methodDefinitions[name], `Verdrahtung verweist auf fehlende Methode: ${name}`));
Object.keys(declarations).forEach(name => {
  const expected = new Set(methodDefinitions[name].dependencies.concat(dynamicDependencies[name] || []));
  const excessive = declarations[name].filter(dependency => !expected.has(dependency));
  assert.strictEqual(excessive.length, 0, `${name}: überflüssige oder versteckte Verdrahtung: ${excessive.join(', ')}`);
});
const allowedLayerDependencies = {
  domain: ['domain'],
  projections: ['domain', 'projections'],
  repositories: ['infrastructure', 'repositories'],
  infrastructure: ['domain', 'infrastructure', 'services'],
  services: ['domain', 'infrastructure', 'projections', 'repositories', 'services'],
  'use-cases': ['domain', 'infrastructure', 'projections', 'repositories', 'services'],
  transport: ['domain', 'infrastructure', 'transport'],
  controllers: ['controllers', 'domain', 'infrastructure', 'services', 'transport', 'use-cases']
};
Object.keys(declarations).forEach(name => declarations[name].forEach(dependency => {
  if (!methodDefinitions[dependency]) return;
  const sourceLayer = methodDefinitions[name].layer, targetLayer = methodDefinitions[dependency].layer;
  assert((allowedLayerDependencies[sourceLayer] || []).includes(targetLayer), `${name}: verbotene Schichtrichtung ${sourceLayer} -> ${targetLayer} (${dependency}).`);
}));
const visitedDependencies = {}, activeDependencies = {};
function visitDependency(name, pathItems) {
  assert(!activeDependencies[name], `Zyklische Abhängigkeit: ${pathItems.concat(name).join(' -> ')}`);
  if (visitedDependencies[name]) return;
  activeDependencies[name] = true;
  (declarations[name] || []).filter(dependency => declarations[dependency]).forEach(dependency => visitDependency(dependency, pathItems.concat(name)));
  activeDependencies[name] = false; visitedDependencies[name] = true;
}
Object.keys(declarations).forEach(name => visitDependency(name, []));
assert(/'server\/composition\/dependency-binder\.js'\s*\r?\n?\s*\];\s*$/.test(manifest), 'Der Dependency-Binder wird nicht als letztes Servermodul geladen.');

['profile-highlights.js', 'channel-access.js', 'auto-update.js', 'lifecycle.js', 'domain/catalogs.js', 'domain/living-room-catalog.js', 'services/visit-service.js', 'services/panel-refresh-service.js', 'services/interaction-text-service.js', 'services/profile-highlight-sync-service.js'].forEach(name => {
  assert(!fs.existsSync(layout.runtimeToSource(`server/${name}`)), `Veraltetes Sammelmodul ist weiterhin vorhanden: server/${name}`);
});

const requiredClientDirectories = ['app', 'api', 'state', 'views', 'interactions', 'components', 'templates', 'styles'];
requiredClientDirectories.forEach(name => assert(fs.existsSync(path.join(clientRoot, name)), `Verbindlicher Clientpfad fehlt: www/${name}/`));
['client', 'css'].forEach(name => assert(!fs.existsSync(path.join(clientRoot, name)), `Veralteter Clientpfad ist weiterhin vorhanden: www/${name}/`));
const htmlFiles = [path.join(clientRoot, 'index.html'), path.join(clientRoot, 'overlay.html')];
assert(!fs.existsSync(path.join(clientRoot, 'user-panel.html')), 'Veraltete HTML-Shell www/user-panel.html ist weiterhin vorhanden.');
htmlFiles.forEach(file => {
  const html = source(file);
  assert(!/<style\b/i.test(html), `${relative(file)} enthält Inline-CSS.`);
  assert(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), `${relative(file)} enthält Inline-JavaScript.`);
  adviseSizeLimit(file, 4000, 'Einstiegspunkt über dem Richtwert');
});
const packageVersion = JSON.parse(source(path.join(layout.projectRoot, 'package.json'))).version;
const publicVersion = packageVersion.replace(/\.0$/, '');
function assetPath(link) { return link.split('?')[0]; }
function assetVersion(link) { return new URL(link, 'https://michasecke.local/').searchParams.get('v'); }
const shellHtml = htmlFiles.map(source);
const scriptLinks = shellHtml.flatMap(html => [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(match => match[1]));
const scriptMatches = scriptLinks.map(assetPath);
scriptMatches.forEach(link => assert(fs.existsSync(path.join(clientRoot, link)), `Client-Skript fehlt: ${link}`));
const moduleLoaders = ['app/module-loader.js', 'app/overlay-module-loader.js'];
moduleLoaders.forEach(loader => assert(scriptMatches.includes(loader), `${loader} wird von keiner HTML-Shell geladen.`));
const loaderMatches = moduleLoaders.flatMap(loader => [...source(path.join(clientRoot, loader)).matchAll(/'([A-Za-z0-9_\/-]+\.js)'/g)].map(match => match[1]));
const loadedClientPaths = new Set(scriptMatches.concat(loaderMatches));
moduleLoaders.forEach(loader => assert(source(path.join(clientRoot, loader)).includes(`version='${publicVersion}'`), `${loader} verwendet nicht die öffentliche Paketversion.`));
const styleLinks = shellHtml.flatMap(html => [...html.matchAll(/<link[^>]+href="([^"]+\.css\?v=[^"]+)"/g)].map(match => match[1]));
const styleMatches = styleLinks.map(assetPath);
styleMatches.forEach(link => assert(fs.existsSync(path.join(clientRoot, link)), `Client-Stylesheet fehlt: ${link}`));
scriptLinks.concat(styleLinks).forEach(link => assert.strictEqual(assetVersion(link), publicVersion, `Assetversion stimmt nicht: ${link}`));
const clientCodeDirectories = ['app', 'api', 'state', 'views', 'interactions', 'components', 'templates'];
const clientFiles = clientCodeDirectories.flatMap(name => walk(path.join(clientRoot, name))).filter(file => file.endsWith('.js'));
clientFiles.forEach(file => assert(loadedClientPaths.has(relative(file).replace(/^www\//, '')), `${relative(file)} wird von der HTML-Shell nicht geladen.`));
clientFiles.filter(file => /(?:bootstrap|registry|loader|navigation|index)\.js$/i.test(file))
  .forEach(file => adviseSizeLimit(file, 4000, 'Strukturdatei über dem Richtwert'));
clientFiles.forEach(file => [...source(file).matchAll(/function\s*(?:[A-Za-z0-9_$]+\s*)?\(([^)]*)\)/g)].forEach(match => {
  const count = match[1].split(',').map(item => item.trim()).filter(Boolean).length;
  assert(count < 4, `${relative(file)}: Clientfunktion benötigt ab vier Parametern ein Optionsobjekt.`);
}));
walk(path.join(clientRoot, 'views')).filter(file => file.endsWith('.js')).forEach(file => {
  assertAbsent(file, [/Client\.sendEvent/, /M\.send\s*\(/], 'Renderer sendet selbst eine Aktion');
});
const clientEventSenders = clientFiles.filter(file => /Client\.sendEvent/.test(source(file)));
assert.deepStrictEqual(clientEventSenders.map(relative), ['www/api/transport.js'], 'Client.sendEvent ist nicht ausschließlich im Transport gekapselt.');
// Git speichert leere Ordner nicht; derzeit verwendet der Client keine WAV-Dateien.
const soundDirectory = path.join(clientRoot, 'sounds');
const soundFiles = (fs.existsSync(soundDirectory) ? walk(soundDirectory) : []).filter(file => /\.wav$/i.test(file));
const clientSource = clientFiles.map(source).join('\n');
soundFiles.forEach(file => assert(clientSource.includes(`sounds/${path.basename(file)}`), `${relative(file)} wird vom Client nicht verwendet.`));

assert(fs.existsSync(apiDirectory) && fs.existsSync(emulatorDirectory), 'project/API/ oder die gemeinsame Emulator-Laufzeit project/emulator/project/Emulator fehlt.');
const apiFiles = fs.readdirSync(apiDirectory).sort();
assert.deepStrictEqual(apiFiles, ['knuddels-userapp-backend-api.js', 'knuddels-webapp-frontend-api.js'],
  'project/API/ enthält nicht genau die beiden Referenzdateien; die offiziellen Submodule liegen unter project/api im Repository-Stamm.');
const backendApi = source(path.join(apiDirectory, 'knuddels-userapp-backend-api.js'));
const frontendApi = source(path.join(apiDirectory, 'knuddels-webapp-frontend-api.js'));
['execute', 'refreshHooks', 'getDefaultLogger', 'getAppAccess', 'getDefaultBotUser', 'getChannel', 'getAppProfileEntryAccess', 'getToplistAccess', 'getPersistence', 'headerbarContent', 'HTMLFile', 'UserType', 'AppViewMode', 'ToplistDisplayType'].forEach(symbol => assert(backendApi.includes(symbol), `Backend-API-Referenz enthält ${symbol} nicht.`));
['addEventListener', 'pageData', 'sendEvent', 'playSound', 'prefetchSound'].forEach(symbol => assert(frontendApi.includes(symbol), `Frontend-API-Referenz enthält ${symbol} nicht.`));
['server.js', 'package.json', 'package-lock.json', 'runtime/appRunner.js', 'www/index.html', 'www/client-api.js'].forEach(name => assert(fs.existsSync(path.join(emulatorDirectory, name)), `Gemeinsame Emulator-Datei fehlt: ${name}`));
const packageConfig = JSON.parse(source(path.join(layout.projectRoot, 'package.json')));
['dev', 'emulator', 'build'].forEach(name => assert(packageConfig.scripts[name], `npm-Skript fehlt: ${name}`));
assert(/tools\/start-emulator\.js/.test(packageConfig.scripts.emulator),
  'npm run emulator verwendet nicht den projektspezifischen, laufzeitdatengeschützten Emulatorstart.');
assert(!fs.existsSync(path.join(layout.projectRoot, 'tools', 'emulator')), 'Veraltete zweite Emulator-Kopie ist weiterhin vorhanden.');
assert(!/(?:require\s*\(|\bimport\s+)/.test(serverFiles.map(source).join('\n')), 'Servermodule besitzen versteckte Dateiimporte statt deklarativer Verdrahtung.');
const productionLayers = ['composition', 'controllers', 'domain', 'infrastructure', 'projections', 'repositories', 'services', 'transport', 'use-cases'];
productionLayers.forEach(name => assert(fs.existsSync(path.join(testRoot, 'backend', name)), `Teststruktur spiegelt server/${name}/ nicht.`));

const headerbarContext = { App: {} };
vm.runInNewContext(source(path.join(backendRoot, 'transport', 'headerbar-configuration.js')), headerbarContext);
const headerbar = headerbarContext.App.headerbarConfiguration;
assert.strictEqual(headerbar.assetPath, 'index.html', 'Headerbar verwendet nicht die verbindliche HTML-Shell.');
assert(Number.isInteger(headerbar.height) && headerbar.height >= headerbar.minimumHeight && headerbar.height <= headerbar.maximumHeight,
  'Headerbar-Höhe liegt außerhalb der zentralen Plattformgrenzen.');
assert.strictEqual(headerbar.minimumHeight, 240, 'Minimale Headerbar-Höhe entspricht nicht dem Plattformvertrag.');
assert.strictEqual(headerbar.maximumHeight, 500, 'Maximale Headerbar-Höhe entspricht nicht dem Plattformvertrag.');
assert(/node tools\/sync-upload\.js/.test(packageConfig.scripts.build), 'Build verwendet nicht den atomaren, zielpfadgebundenen Synchronisierer.');
assert(!fs.existsSync(path.join(layout.projectRoot, 'tools', 'sync-upload.ps1')), 'Unsicherer alter PowerShell-Synchronisierer ist weiterhin vorhanden.');

const allSource = delivered.map(source).join('\n');
assert(!/_getMichaseckeState/.test(allSource), 'Ein globaler Panel-Snapshot ist weiterhin vorhanden.');
assert(!/JSON\.stringify\(HTMLFile\.pageData\)/.test(allSource), 'Alter pageData-Monolith ist weiterhin vorhanden.');
assert(/panelPayloadLimit\s*=\s*9500/.test(allSource), 'Die Event- und pageData-Sicherheitsgrenze ist nicht auf 9.500 Zeichen festgelegt.');

// Die sichtbare appVersion muss zur Paketversion passen; automatische Updates steuert autoUpdate.
const appConfigVersion = (source(path.join(layout.projectRoot, 'config', 'app.config')).match(/^appVersion=(.+)$/m) || [])[1];
assert.strictEqual(appConfigVersion && appConfigVersion.trim(), publicVersion,
  `appVersion in project/config/app.config (${appConfigVersion}) weicht von der öffentlichen Paketversion (${publicVersion}) ab.`);

console.log(`Architekturprüfung erfolgreich: ${serverFiles.length} Servermodule, ${clientFiles.length} Clientmodule, ${delivered.length} ausgelieferte Textdateien.`);
reportAdvisories();
