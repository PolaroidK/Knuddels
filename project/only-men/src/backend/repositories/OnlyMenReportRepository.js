// Speichert Meldungen in kleinen Seiten; der Index wird erst nach allen Seiten ersetzt.
OM.repository.createReportRepository = function() {
    var persistence = KnuddelsServer.getPersistence(), rootKey = OM.config.reportsKey;
    function list(value) { return Object.prototype.toString.call(value) === '[object Array]' ? value : []; }
    function load() {
        var stored = persistence.getObject(rootKey, []), reports = [], i;
        if (Object.prototype.toString.call(stored) === '[object Array]') { return stored; }
        if (!stored || stored.schema !== 3) { return reports; }
        for (i = 0; i < list(stored.pages).length; i++) { reports = reports.concat(list(persistence.getObject(stored.pages[i], []))); }
        return reports;
    }
    function save(reports) {
        var previous = persistence.getObject(rootKey, []), generation = Number(previous && previous.generation || 0) + 1;
        var pages = [], created = [], page = [], i, key;
        if (previous && previous.schema === 3 && JSON.stringify(reports) === JSON.stringify(load())) { return; }
        function writePage(values) {
            var pageKey = rootKey + '.v3.' + generation + '.' + pages.length;
            if (JSON.stringify(values).length > 90000) { throw new Error('Meldungsseite ist zu groß.'); }
            persistence.setObject(pageKey, values); created.push(pageKey); pages.push(pageKey);
        }
        try {
            for (i = 0; i < reports.length; i++) {
                page.push(reports[i]);
                if (page.length === 10) { writePage(page); page = []; }
            }
            if (page.length) { writePage(page); }
            persistence.setObject(rootKey, { schema: 3, generation: generation, pages: pages });
        } catch (error) {
            for (i = 0; i < created.length; i++) { persistence.deleteObject(created[i]); }
            throw error;
        }
        for (i = 0; i < list(previous && previous.pages).length; i++) {
            key = previous.pages[i]; persistence.deleteObject(key);
        }
    }
    return { loadReports: load, saveReports: save };
};
