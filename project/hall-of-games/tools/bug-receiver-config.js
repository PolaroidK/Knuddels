// Liest ausschließlich die für die Auslieferung erlaubten Empfängerwerte.
const fs = require('fs');
const path = require('path');

function parseReceiver(text) {
  let value;
  try { value = JSON.parse(text.replace(/^\uFEFF/, '')); } catch (error) {
    // Parsermeldungen können Ausschnitte des geheimen Inhalts enthalten.
    throw new Error('Bugpostfach-Konfiguration enthält kein gültiges JSON.');
  }
  if (!value || typeof value.workerUrl !== 'string' || typeof value.submitToken !== 'string' ||
      !/^https:\/\/[A-Za-z0-9.-]+\.workers\.dev\/?$/.test(value.workerUrl) ||
      !/^[A-Za-z0-9_-]{32,128}$/.test(value.submitToken)) {
    throw new Error('Bugpostfach-Konfiguration ist ungültig: workerUrl (HTTPS, workers.dev) und submitToken (32–128 Zeichen) erforderlich.');
  }
  return { url: value.workerUrl.replace(/\/$/, ''), token: value.submitToken };
}

function readReceiverFile(file) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch (error) {
    throw new Error('Bugpostfach-Konfiguration kann nicht gelesen werden. HOG_BUG_RECEIVER_CONFIG und Dateizugriff prüfen.');
  }
  return parseReceiver(text);
}

function loadBugReceiver(root, env = process.env) {
  const hasJson = env.HOG_BUG_RECEIVER_JSON !== undefined;
  const hasFile = env.HOG_BUG_RECEIVER_CONFIG !== undefined;
  if (hasJson && hasFile) {
    throw new Error('Nur HOG_BUG_RECEIVER_JSON oder HOG_BUG_RECEIVER_CONFIG setzen, nicht beide.');
  }
  if (hasJson) {
    if (!env.HOG_BUG_RECEIVER_JSON.trim()) {
      throw new Error('HOG_BUG_RECEIVER_JSON fehlt oder ist leer. In CI das gleichnamige Actions-Secret bereitstellen.');
    }
    return parseReceiver(env.HOG_BUG_RECEIVER_JSON);
  }
  if (hasFile) {
    if (!env.HOG_BUG_RECEIVER_CONFIG.trim()) {
      throw new Error('HOG_BUG_RECEIVER_CONFIG ist leer. Einen Konfigurationspfad angeben.');
    }
    return readReceiverFile(path.resolve(root, env.HOG_BUG_RECEIVER_CONFIG));
  }
  if (!env.CI) {
    const local = path.resolve(root, '..', '..', '.local', 'hall-of-games', 'bug-receiver.json');
    const legacy = [path.join(root, '.local', 'bug-receiver.json')];
    const example = path.join(root, 'tests', 'hilfen', 'bug-receiver.json');
    const exampleTarget = local + '.example';
    if (!fs.existsSync(exampleTarget) && fs.existsSync(example)) {
      try {
        fs.mkdirSync(path.dirname(local), { recursive: true });
        fs.copyFileSync(example, exampleTarget, fs.constants.COPYFILE_EXCL);
      } catch (error) {
        if (error.code !== 'EEXIST') { throw new Error('Das lokale Konfigurationsbeispiel konnte nicht angelegt werden.'); }
      }
    }
    if (env.USERPROFILE) {
      legacy.push(path.join(env.USERPROFILE, 'Desktop', 'Hall of Games Bug-Meldungen', 'Verbindung', 'poller-config.json'));
    }
    if (!fs.existsSync(local)) {
      const previous = legacy.find(file => fs.existsSync(file));
      if (previous) {
        try {
          fs.mkdirSync(path.dirname(local), { recursive: true });
          fs.copyFileSync(previous, local, fs.constants.COPYFILE_EXCL);
        } catch (error) {
          if (error.code !== 'EEXIST') { throw new Error('Lokale Bugpostfach-Konfiguration konnte nicht übernommen werden.'); }
        }
      }
    }
    if (fs.existsSync(local)) { return readReceiverFile(local); }
  }
  throw new Error('Bugpostfach-Konfiguration fehlt. HOG_BUG_RECEIVER_CONFIG oder HOG_BUG_RECEIVER_JSON setzen; lokal ist auch .local/hall-of-games/bug-receiver.json im Repository-Stamm möglich.');
}

module.exports = { loadBugReceiver };
