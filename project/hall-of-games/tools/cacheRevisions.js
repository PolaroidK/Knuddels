// Berechnet Paketkennungen aus Quellen und dem einzigen deklarativen Manifest.
const crypto = require('crypto');

function matches(key, scope, dependency) {
  const prefix = scope + '/' + dependency;
  return key === prefix || dependency.endsWith('/') && key.startsWith(prefix);
}

function dependencies(sources, scope, paths = []) {
  return sources.filter((source) => paths.some((dependency) => matches(source.key, scope, dependency)));
}

function hashSources(sources, readContent) {
  const unique = new Map(sources.map((source) => [source.key, source]));
  const hash = crypto.createHash('sha256');
  Array.from(unique.keys()).sort().forEach((key) => {
    hash.update(key).update(readContent(unique.get(key).file));
  });
  return 'r' + hash.digest('hex').slice(0, 12);
}

function cacheRevisions(clientSources, backendSources, packages, readContent) {
  const shared = dependencies(clientSources, 'client', packages.shared && packages.shared.clientDependencies);
  const ids = Array.from(new Set(clientSources.map((source) => source.key.match(/^client\/games\/([^/]+)\//)).filter(Boolean).map((match) => match[1]))).sort();
  const games = {};
  ids.forEach((id) => {
    const entry = packages[id];
    if (!entry) { throw new Error('Spielpaket fehlt im Manifest: ' + id); }
    const own = clientSources.concat(backendSources).filter((source) => source.key.startsWith('client/games/' + id + '/') || source.key.startsWith('backend/games/' + id + '/'));
    games[id] = hashSources(shared.concat(
      own,
      dependencies(clientSources, 'client', entry.assets),
      dependencies(clientSources, 'client', entry.clientDependencies),
      dependencies(backendSources, 'backend', entry.backendDependencies)
    ), readContent);
  });
  // Gemeinsame Dateien werden mit der HOG-Kennung ausgeliefert. Deren eigene
  // CSS-Unterressourcen müssen ebenfalls bei Änderungen frische URLs erhalten.
  const common = clientSources.filter((source) => !source.key.startsWith('client/games/')).concat(
    backendSources.filter((source) => !/^backend\/(?:games|shared)\//.test(source.key))
  );
  return { default: hashSources(common, readContent), games };
}

module.exports = { cacheRevisions, dependencies };
