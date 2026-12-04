// Globaler Namensraum der App. require() teilt sich den globalen Scope,
// daher hängen alle Module ihre Fabriken an HOG.
var HOG = {
  version: '1.1',
  buildNumber: 2,
  assetRevision: typeof HOG_ASSET_REVISION === 'string' ? HOG_ASSET_REVISION : 'development',
  assetRevisions: typeof HOG_ASSET_REVISIONS === 'object' && HOG_ASSET_REVISIONS ? HOG_ASSET_REVISIONS : { default: 'development', games: {} },
  core: {
    assetRevisionFor: function (path) { var match = String(path).match(/^games\/([^/]+)\//), games = HOG.assetRevisions.games || {}; return match && games[match[1]] ? games[match[1]] : HOG.assetRevision; },
    assetPath: function (path) { return String(path).replace(/\.html$/, '.' + HOG.core.assetRevisionFor(path) + '.html'); },
    assetUrl: function (path) { var value = String(path), revision = HOG.core.assetRevisionFor(path); return value + (value.indexOf('?') === -1 ? '?' : '&') + 'v=' + revision; },
    htmlFile: function (path, pageData) {
      var data = pageData || {}, serialized;
      data.assetRevision = HOG.core.assetRevisionFor(path);
      try { serialized = JSON.stringify(data); } catch (error) { throw new Error('Seitendaten für ' + path + ' können nicht serialisiert werden.'); }
      if (serialized.length > 9500) { throw new Error('Seitendaten für ' + path + ' haben ' + serialized.length + ' Zeichen (max. 9500). Daten fachlich aufteilen und nachladen.'); }
      return new HTMLFile(HOG.core.assetPath(path), JSON.parse(serialized));
    }
  },
  game: {},
  games: {},
  ui: {}
};
