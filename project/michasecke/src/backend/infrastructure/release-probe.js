// Liest nur die erzeugten Zielmetadaten und prüft die erwarteten Laufzeitdateien.
var MichaseckeReleaseProbe = null;
App._releaseProbe = function() {
    var descriptor = 'server/release-metadata.js';
    function validVersion(value) { return typeof value === 'string' && value.length <= 32 && /^[1-9][0-9]*\.(0|[1-9][0-9]*)$/.test(value) && !/\s/.test(value); }
    function read() {
        var previous = MichaseckeReleaseProbe, target = null, received = false;
        try {
            MichaseckeReleaseProbe = function(value) {
                if (received) { throw new Error('Doppelte Versionsprobe.'); }
                received = true; target = value;
            };
            KnuddelsServer.execute(descriptor);
        } finally { MichaseckeReleaseProbe = previous; }
        if (!target || target.schema !== 1 || !validVersion(target.version) ||
                typeof target.buildNumber !== 'number' || !isFinite(target.buildNumber) ||
                target.buildNumber < 1 || target.buildNumber > 9007199254740991 ||
                Math.floor(target.buildNumber) !== target.buildNumber || !Array.isArray(target.fileGroups) ||
                !target.fileGroups.length || target.fileGroups.length > 500) { throw new Error('Ungültige Zielmetadaten.'); }
        var files = [], i, j, group;
        for (i = 0; i < target.fileGroups.length; i += 1) {
            group = target.fileGroups[i];
            if (!Array.isArray(group) || group.length !== 2 || typeof group[0] !== 'string' ||
                    !Array.isArray(group[1]) || !group[1].length) { throw new Error('Ungültige Dateigruppe.'); }
            for (j = 0; j < group[1].length; j += 1) {
                if (typeof group[1][j] !== 'string' || group[1][j].indexOf('/') !== -1) { throw new Error('Ungültiger Dateiname.'); }
                files.push((group[0] === '.' ? '' : group[0] + '/') + group[1][j]);
                if (files.length > 2000) { throw new Error('Dateiplan ist zu groß.'); }
            }
        }
        return { version: target.version, buildNumber: target.buildNumber, files: files };
    }
    function checkFiles(target) {
        var cache = {}, seen = {}, missing = [], i, file, slash, directory, name, entries, j, key;
        for (i = 0; i < target.files.length; i += 1) {
            file = target.files[i];
            if (typeof file !== 'string' || file.length > 240 ||
                    !/^(main\.js|config\.js|app\.config|(server|www)\/[a-zA-Z0-9_.\/-]+)$/.test(file) ||
                    /(^|\/)\.{1,2}(\/|$)/.test(file) || file.indexOf('//') !== -1 ||
                    file.charAt(file.length - 1) === '/' || seen['f' + file]) { throw new Error('Ungültiger Dateiplan.'); }
            seen['f' + file] = true;
            slash = file.lastIndexOf('/'); directory = slash < 0 ? '.' : file.slice(0, slash);
            name = file.slice(slash + 1); key = 'd' + directory;
            if (!cache[key]) {
                entries = KnuddelsServer.listFiles(directory);
                if (!entries || typeof entries.length !== 'number' || entries.length > 10000) { throw new Error('Dateiliste fehlt.'); }
                cache[key] = {};
                for (j = 0; j < entries.length; j += 1) { cache[key]['f' + String(entries[j])] = true; }
            }
            if (!cache[key]['f' + name]) { missing.push(file); }
        }
        ['main.js', 'config.js', 'app.config', 'www/index.html', descriptor,
            'server/services/app-update-inspection-service.js', 'server/infrastructure/release-probe.js'].forEach(function(required) {
            if (!seen['f' + required]) { throw new Error('Unvollständiger Dateiplan.'); }
        });
        if (missing.length) { throw new Error('Unvollständiges Updatepaket.'); }
    }
    return { read: read, checkFiles: checkFiles };
};
