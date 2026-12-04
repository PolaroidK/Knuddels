const fs = require('fs');
const os = require('os');
const path = require('path');

// Löscht ausschließlich eigene, entbehrliche Arbeitsdateien direkt. Keine Produktdatenlöschung.
function removePath(target, options = {}) {
    const root = path.resolve(options.root || os.tmpdir());
    const absolute = path.resolve(target);
    const relative = path.relative(root, absolute);
    if (!relative || relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
        throw new Error('Löschziel liegt außerhalb des freigegebenen Arbeitsbereichs.');
    }
    let current = root;
    for (const part of relative.split(path.sep)) {
        current = path.join(current, part);
        if (fs.existsSync(current) && fs.lstatSync(current).isSymbolicLink()) {
            throw new Error('Verknüpfungen sind kein Löschziel für Arbeitsdateien.');
        }
    }
    if (!fs.existsSync(absolute)) return;
    fs.rmSync(absolute, { recursive: true, force: true, maxRetries: options.maxRetries ?? 3, retryDelay: options.retryDelay ?? 100 });
}

module.exports = { removePath };
