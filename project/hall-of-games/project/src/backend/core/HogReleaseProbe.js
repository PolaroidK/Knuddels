// Führt nur erzeugte Datenproben aus; Fachmodule und laufende HOG-Konfiguration bleiben erhalten.
var HogReleaseProbe = null;
HOG.core.createReleaseProbe = function () {
  var descriptor = 'server/core/HogReleaseMetadata.js';
  function version(value) { return typeof value === 'string' && value.length <= 32 && /^[1-9][0-9]*\.(0|[1-9][0-9]*)$/.test(value) && !/\s/.test(value); }
  function build(value) { return typeof value === 'number' && isFinite(value) && value >= 1 && value <= 9007199254740991 && Math.floor(value) === value; }
  function execute(file) {
    var previous = HogReleaseProbe, result = null, received = false;
    try {
      HogReleaseProbe = function (value) { if (received) { throw new Error('Doppelte Versionsprobe.'); } received = true; result = value; };
      KnuddelsServer.execute(file);
    } finally { HogReleaseProbe = previous; }
    if (!received || !result || result.schema !== 1) { throw new Error('Versionsmetadaten fehlen.'); }
    return result;
  }
  function read() {
    var target = execute(descriptor), files = [], i, j, k, part, group;
    if (target.kind !== 'release' || !version(target.version) || !build(target.buildNumber) ||
        !Array.isArray(target.parts) || !target.parts.length || target.parts.length > 256) { throw new Error('Ungültige Zielversion oder Buildnummer.'); }
    for (i = 0; i < target.parts.length; i++) {
      if (target.parts[i] !== 'server/release-files/part-' + (i + 1) + '.js') { throw new Error('Ungültiger Metadatenpfad.'); }
      part = execute(target.parts[i]);
      if (part.kind !== 'files' || part.version !== target.version || part.buildNumber !== target.buildNumber || part.part !== i + 1 ||
          !Array.isArray(part.fileGroups) || !part.fileGroups.length) { throw new Error('Unvollständige oder vermischte Versionsmetadaten.'); }
      for (j = 0; j < part.fileGroups.length; j++) {
        group = part.fileGroups[j];
        if (!Array.isArray(group) || group.length !== 2 || typeof group[0] !== 'string' || !Array.isArray(group[1]) || !group[1].length) { throw new Error('Ungültige Dateigruppe.'); }
        for (k = 0; k < group[1].length; k++) {
          if (typeof group[1][k] !== 'string' || group[1][k].indexOf('/') !== -1) { throw new Error('Ungültiger Dateiname.'); }
          files.push((group[0] === '.' ? '' : group[0] + '/') + group[1][k]);
          if (files.length > 20000) { throw new Error('Dateiplan ist zu groß.'); }
        }
      }
    }
    return { version: target.version, buildNumber: target.buildNumber, files: files, parts: target.parts };
  }
  function checkFiles(target) {
    var cache = {}, seen = {}, missing = [], i, j, file, slash, directory, name, entries, key;
    for (i = 0; i < target.files.length; i++) {
      file = target.files[i];
      if (!/^(main\.js|app\.config|(server|www)\/[a-zA-Z0-9_.\/-]+)$/.test(file) || file.length > 240 ||
          /(^|\/)\.{1,2}(\/|$)/.test(file) || file.indexOf('//') !== -1 || file.charAt(file.length - 1) === '/' || seen['f' + file]) { throw new Error('Ungültiger Dateiplan.'); }
      seen['f' + file] = true; slash = file.lastIndexOf('/'); directory = slash < 0 ? '.' : file.slice(0, slash); name = file.slice(slash + 1); key = 'd' + directory;
      if (!cache[key]) {
        entries = KnuddelsServer.listFiles(directory);
        if (!entries || typeof entries.length !== 'number' || entries.length > 20000) { throw new Error('Dateiliste fehlt.'); }
        cache[key] = {}; for (j = 0; j < entries.length; j++) { cache[key]['f' + String(entries[j])] = true; }
      }
      if (!cache[key]['f' + name]) { missing.push(file); }
    }
    ['main.js', 'app.config', descriptor, 'server/core/HogNamespace.js', 'server/core/HogAppUpdate.js',
      'server/core/HogReleaseProbe.js', 'server/core/HogApplicationComposition.js'].concat(target.parts).forEach(function (required) {
      if (!seen['f' + required]) { throw new Error('Unvollständiger Dateiplan.'); }
    });
    if (missing.length) { throw new Error('Unvollständiges Updatepaket.'); }
  }
  return { read: read, checkFiles: checkFiles };
};
