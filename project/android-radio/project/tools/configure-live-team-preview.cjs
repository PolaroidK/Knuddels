const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const auth = require('firebase-tools/lib/auth.js');
const { configPath, readLocalConfig } = require('./local-firebase-preview.cjs');
const root = path.resolve(__dirname, '../..');

async function configure() {
  const source = fs.readFileSync(path.join(root, 'project/firebase/hosting/preview/firebase-config.js'), 'utf8');
  const field = name => source.match(new RegExp(name + ':\\s*"([^"]+)"'))?.[1];
  const appId = field('appId'), projectNumber = field('messagingSenderId');
  if (field('projectId') !== 'radio-mischwerk' || !appId || !/^\d+$/.test(projectNumber)) throw new Error('Die Radio-Konfiguration fehlt.');
  const account = auth.getProjectDefaultAccount(path.join(root, 'project/firebase'));
  if (!account?.tokens?.refresh_token) throw new Error('Bitte zuerst mit der Firebase CLI anmelden.');
  const access = await auth.getAccessToken(account.tokens.refresh_token, []);
  const headers = { Authorization: `Bearer ${access.access_token}`, 'Content-Type': 'application/json' };
  const api = 'https://firebaseappcheck.googleapis.com/v1/';
  let existing;
  try { existing = readLocalConfig(); } catch { /* Noch nicht eingerichtet. */ }
  if (existing && existing.appId === appId && existing.projectNumber === projectNumber) {
    const response = await fetch(api + existing.tokenResource, { headers, signal: AbortSignal.timeout(15000) });
    if (response.ok) return;
    if (response.status !== 404) throw new Error('Die vorhandene lokale Firebase-Freigabe konnte nicht geprüft werden.');
  }
  const secret = randomUUID();
  const response = await fetch(api + `projects/${projectNumber}/apps/${appId}/debugTokens`, {
    method: 'POST', headers, body: JSON.stringify({ displayName: 'Lokale Homepage-Teamverwaltung', token: secret }), signal: AbortSignal.timeout(20000),
  });
  const data = await response.json();
  if (!response.ok || typeof data.name !== 'string') throw new Error('Die lokale Firebase-Freigabe konnte nicht eingerichtet werden (HTTP ' + response.status + ').');
  const target = configPath();
  try {
    fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
    fs.writeFileSync(target, JSON.stringify({ projectId: 'radio-mischwerk', appId, projectNumber, tokenResource: data.name, debugToken: secret }), { mode: 0o600 });
  } catch (error) {
    await fetch(api + data.name, { method: 'DELETE', headers, signal: AbortSignal.timeout(15000) });
    throw error;
  }
}

if (require.main === module) configure().then(() => console.log('Lokaler Zugang zum echten Firebase-Projekt ist vorbereitet.'))
  .catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { configure };
