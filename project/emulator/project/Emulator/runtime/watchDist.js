const fs = require('fs');
const path = require('path');

function watchDist(directory, changed, log = console.warn) {
    const root = path.resolve(directory), watchers = [];
    let closed = false;
    let rootWatcher = null;
    function observe(target, options, handler) {
        try {
            const watcher = fs.watch(target, options, (type, name) => { if (!closed) handler(String(name || '').replace(/\\/g, '/'), type); });
            watcher.on('error', error => {
                if (closed) return;
                log('Ordnerbeobachtung wird erneuert: ' + error.message);
                changed();
            });
            watchers.push(watcher);
            return watcher;
        } catch (error) { log('Ordnerbeobachtung: ' + error.message); }
    }
    function observeCurrentRoot() {
        if (rootWatcher) {
            rootWatcher.close();
            const index = watchers.indexOf(rootWatcher);
            if (index >= 0) watchers.splice(index, 1);
            rootWatcher = null;
        }
        if (!fs.existsSync(root)) return;
        rootWatcher = observe(root, { recursive: true }, name => {
            if (/^(?:www|server)(?:\/|$)/.test(name) || /^(?:main|config)\.js$|^app\.config$/.test(name)) changed();
        });
    }
    // Die Beobachtung des neuen Ordners wird sofort angebunden. Bis zum Ende
    // eines Backend-Neustarts kann bereits die nächste Datei geändert werden.
    observe(path.dirname(root), {}, (name, type) => {
        if (type === 'rename' && (!name || name === path.basename(root))) {
            observeCurrentRoot();
            changed();
        }
    });
    observeCurrentRoot();
    return { close() { closed = true; for (const watcher of watchers) watcher.close(); } };
}

module.exports = { watchDist };
