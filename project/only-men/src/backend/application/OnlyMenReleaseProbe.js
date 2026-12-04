// Liest nur die erzeugten Zielmetadaten und prüft die erwarteten Laufzeitdateien.
OM.service.createReleaseProbe = function() {
    var descriptor = 'server/core/OnlyMenRelease.js';
    function validVersion(value) { return typeof value === 'string' && value.length <= 32 && /^[1-9][0-9]*\.(0|[1-9][0-9]*)$/.test(value) && !/\s/.test(value); }
    function read() {
        var previous = OnlyMenReleaseProbe, target = null, received = false;
        try {
            OnlyMenReleaseProbe = function(value) {
                if (received) { throw new Error('Doppelte Versionsprobe.'); }
                received = true; target = value;
            };
            KnuddelsServer.execute(descriptor);
        } finally { OnlyMenReleaseProbe = previous; }
        if (!target || target.schema !== 1 || !validVersion(target.version) ||
                typeof target.buildNumber !== 'number' || !isFinite(target.buildNumber) ||
                target.buildNumber < 1 || target.buildNumber > 9007199254740991 ||
                Math.floor(target.buildNumber) !== target.buildNumber || !Array.isArray(target.files) ||
                !target.files.length || target.files.length > 2000) { throw new Error('Ungültige Zielmetadaten.'); }
        return target;
    }
    function checkFiles(target) {
        var cache = {}, seen = {}, missing = [], i, file, slash, directory, name, entries, j, key;
        for (i = 0; i < target.files.length; i += 1) {
            file = target.files[i];
            if (typeof file !== 'string' || file.length > 240 ||
                    !/^(main\.js|app\.config|(server|www)\/[a-zA-Z0-9_.\/-]+)$/.test(file) ||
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
        ['main.js', 'app.config', descriptor, 'server/core/OnlyMenNamespace.js',
            'server/core/OnlyMenApplication.js', 'server/application/OnlyMenAppUpdateService.js'].forEach(function(required) {
            if (!seen['f' + required]) { throw new Error('Unvollständiger Dateiplan.'); }
        });
        if (missing.length) { throw new Error('Unvollständiges Updatepaket.'); }
    }
    return { read: read, checkFiles: checkFiles };
};
