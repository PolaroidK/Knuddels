// Prüft den vollständigen FTP-Inhalt vor Synchronisierung und beim Vergleich.
const fs = require('fs');
const path = require('path');

const RECEIVER_FILE = 'server/core/HogBugReportDelivery.js';
const TEXT = new Set(['.js', '.html', '.css', '.config', '.json', '.txt']);
const LICENSE_FILE = 'www/assets/licenses/THIRD_PARTY_NOTICES.txt';
const ASSETS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.glb', '.ico', '.woff', '.woff2', '.ttf', '.mp3', '.ogg', '.wav']);
const DEVELOPMENT_PATH = /(?:^|\/)(?:\.git|\.local|build|node_modules|API|Emulator|src|tests?|tools|docs|logs?|tmp)(?:\/|$)/i;

function inspectDist(root, files, receiver, approvedVendorBundles) {
  ['main.js', 'app.config', RECEIVER_FILE].forEach((file) => {
    if (!files.includes(file)) { throw new Error('Unvollständiger FTP-Stand: ' + file + ' fehlt.'); }
  });
  if (files.some(file => approvedVendorBundles.has(file.replace(/^www\//, '')) || file.startsWith('www/assets/icons/')) && !files.includes(LICENSE_FILE)) {
    throw new Error('Erforderliche Drittanbieter-Lizenzhinweise fehlen.');
  }
  let tokenCount = 0;
  files.forEach((file) => {
    const extension = path.extname(file).toLowerCase();
    if (DEVELOPMENT_PATH.test(file) || /(?:^|\/)(?:\.[^/]+|package(?:-lock)?\.json|poller-config\.json)$/i.test(file) ||
        (!['main.js', 'app.config'].includes(file) && !/^server\/.+\.js$/.test(file) && !file.startsWith('www/')) ||
        (!TEXT.has(extension) && !ASSETS.has(extension)) || (extension === '.txt' && file !== LICENSE_FILE)) {
      throw new Error('Unerlaubter Inhalt im FTP-Stand: ' + file);
    }
    const buffer = fs.readFileSync(path.join(root, file));
    const text = buffer.toString('utf8');
    if (TEXT.has(extension) && text.length >= 9500 && !approvedVendorBundles.has(file.replace(/^www\//, ''))) {
      throw new Error(file + ' hat ' + text.length + ' Zeichen (weniger als 9500 erforderlich).');
    }
    const occurrences = text.split(receiver.token).length - 1;
    tokenCount += occurrences;
    if (occurrences && (file !== RECEIVER_FILE || occurrences !== 1)) {
      throw new Error('Empfängerschlüssel außerhalb der erlaubten Auslieferungsstelle gefunden.');
    }
    const declarations = text.match(/\bvar\s+HOG_BUG_RECEIVER_DEFAULT\s*=/g) || [];
    if (declarations.length && (file !== RECEIVER_FILE || declarations.length !== 1)) {
      throw new Error('Unerlaubte Empfängerkonfiguration im FTP-Stand.');
    }
    if (file === RECEIVER_FILE) {
      const assignment = text.match(/^var HOG_BUG_RECEIVER_DEFAULT = (\{[^\r\n]+\});$/m);
      if (!assignment || assignment[1] !== JSON.stringify(receiver)) {
        throw new Error('Die ausgelieferte Bugpostfach-Konfiguration stimmt nicht mit der Buildkonfiguration überein.');
      }
    }
  });
  if (tokenCount !== 1) { throw new Error('Empfängerschlüssel fehlt an der erlaubten Auslieferungsstelle.'); }
}

module.exports = { inspectDist };
