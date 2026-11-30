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
    const local = path.join(root, '.local', 'bug-receiver.json');
    if (fs.existsSync(local)) { return readReceiverFile(local); }
    if (env.USERPROFILE) {
      const legacy = path.join(env.USERPROFILE, 'Desktop', 'Hall of Games Bug-Meldungen', 'Verbindung', 'poller-config.json');
      if (fs.existsSync(legacy)) { return readReceiverFile(legacy); }
    }
  }
  throw new Error('Bugpostfach-Konfiguration fehlt. HOG_BUG_RECEIVER_CONFIG oder HOG_BUG_RECEIVER_JSON setzen; lokal ist auch .local/bug-receiver.json möglich.');
}

module.exports = { loadBugReceiver };
