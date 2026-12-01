const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const auth = require('firebase-tools/lib/auth');
const { sanitizeLookup } = require('../firebase/functions-desktop/fingerprint-contract');
const root = path.resolve(__dirname, '../..');
const project = 'radio-mischwerk', secretId = 'ACOUSTID_APPLICATION_KEY';
const mode = process.argv[2], keyPath = process.argv[3];
const stop = message => { throw Object.assign(new Error(), { safeMessage: message }); };
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

(async () => {
  if (!['check', 'install'].includes(mode) || !keyPath) stop('Aufruf: provision-acoustid.cjs check|install <ausdrücklich bereitgestellte lokale Datei>');
  const original = fs.readFileSync(path.resolve(keyPath));
  const key = original.toString('utf8').replace(/^\uFEFF/, '').trim();
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(key)) stop('Die Datei enthält keinen einzelnen gültig formatierten Anwendungsschlüssel. Es wurde nichts ausgegeben oder gespeichert.');
  // Öffentlicher Fingerprint aus der offiziellen Dokumentation, kein persönliches Audio.
  const page = await fetch('https://acoustid.org/webservice', { signal: AbortSignal.timeout(15000) });
  if (!page.ok) stop('Die öffentliche Lookup-Probe konnte nicht vorbereitet werden.');
  const html = await page.text();
  const example = html.match(/https:\/\/api\.acoustid\.org\/v2\/lookup\?[^"'<>\s]+/);
  if (!example) stop('Die offizielle Fingerprint-Probe fehlt; es wurde nichts gespeichert.');
  const source = new URL(example[0].replaceAll('&amp;', '&'));
  const fingerprint = source.searchParams.get('fingerprint'), duration = source.searchParams.get('duration');
  if (!fingerprint || !/^\d+$/.test(duration || '')) stop('Die offizielle Fingerprint-Probe ist unvollständig.');
  const upstream = await fetch('https://api.acoustid.org/v2/lookup', { method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'MischWerk/1.0' },
    body: new URLSearchParams({ client: key, fingerprint, duration, meta: 'recordings isrcs', format: 'json' }), signal: AbortSignal.timeout(15000) });
  const probe = await upstream.json();
  if (!upstream.ok || probe.status !== 'ok' || !Array.isArray(probe.results)) stop('Der Anwendungsschlüssel wurde vom Lookup-Dienst nicht bestätigt. Es wurde kein Geheimnis angelegt.');
  let sanitized;
  try { sanitized = sanitizeLookup(probe); } catch { stop('Die öffentliche Kandidatenantwort entspricht noch nicht dem begrenzten Recherchevertrag. Es wurde nichts verändert.'); }
  const recordingCount = sanitized.results.reduce((sum, result) => sum + (result.recordings?.length ?? 0), 0);
  if (!recordingCount) stop('Die positive Dokumentationsprobe enthält keine Aufnahme-Metadaten; der vollständige Vertrag ist noch nicht bestätigt.');
  if (!fs.readFileSync(path.resolve(keyPath)).equals(original)) stop('Die Quelldatei wurde zwischenzeitlich verändert. Es wurde nichts gespeichert.');
  const account = auth.getProjectDefaultAccount(path.join(root, 'project/firebase'));
  if (!account?.tokens?.refresh_token) stop('Die bestehende Firebase-CLI-Anmeldung fehlt.');
  const access = await auth.getAccessToken(account.tokens.refresh_token, []);
  const base = `https://secretmanager.googleapis.com/v1/projects/${project}/secrets`;
  async function request(url, method = 'GET', body) {
    return fetch(url, { method, headers: { authorization: 'Bearer ' + access.access_token, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(30000) });
  }
  async function inventory() {
    const values = []; let token;
    do {
      const url = new URL(base); url.searchParams.set('pageSize', '100'); if (token) url.searchParams.set('pageToken', token);
      const response = await request(url);
      if (!response.ok) stop('Die vorhandene Geheimnisablage konnte nicht schreibfrei geprüft werden.');
      const value = await response.json(); values.push(...(value.secrets || [])); token = value.nextPageToken;
    } while (token);
    return values.sort((a, b) => a.name.localeCompare(b.name));
  }
  const before = await inventory(), resource = base + '/' + secretId;
  let created = false, version = null;
  const found = await request(resource);
  if (![200, 404].includes(found.status)) stop('Der vorgesehene Secret-Manager-Eintrag konnte nicht geprüft werden.');
  if (mode === 'install') {
    if (found.status === 404) {
      const create = new URL(base); create.searchParams.set('secretId', secretId);
      if (!(await request(create, 'POST', { replication: { automatic: {} } })).ok) stop('Der Anwendungszugang konnte nicht geschützt angelegt werden.');
      created = true;
    } else {
      const current = await request(resource + '/versions/latest:access');
      if (current.ok) {
        const stored = await current.json();
        if (Buffer.from(stored.payload?.data || '', 'base64').toString('utf8') !== key)
          stop('Eine bereits vorhandene andere Anwendungsbindung wird nicht überschrieben.');
        version = stored.name;
      } else if (current.status !== 404) stop('Die vorhandene Anwendungsbindung konnte nicht sicher verglichen werden.');
    }
    if (!version) {
      const added = await request(resource + ':addVersion', 'POST', { payload: { data: Buffer.from(key).toString('base64') } });
      if (!added.ok) stop('Der Anwendungsschlüssel konnte nicht geschützt übernommen werden.');
      version = (await added.json()).name;
    }
  }
  const after = await inventory();
  const unrelated = values => values.filter(value => !value.name.endsWith('/' + secretId));
  if (digest(unrelated(before)) !== digest(unrelated(after))) stop('Unbeteiligte Secret-Metadaten haben sich verändert; Nachprüfung erforderlich.');
  if (!fs.readFileSync(path.resolve(keyPath)).equals(original)) stop('Die Quelldatei wurde parallel verändert; sie wurde von diesem Werkzeug nicht geschrieben.');
  const result = { at: new Date().toISOString(), mode, applicationKeyValidated: true, providerRequests: 1,
    publicCandidateSchemaVerified: true, publicCandidateCount: sanitized.results.length,
    publicRecordingCount: recordingCount,
    secretId, created, version, originalFileUnchanged: true, unrelatedSecretMetadataUnchanged: true, rawKeyPersistedLocally: false };
  const work = path.join(root, '../../build/android-radio/acoustid-deployment'); fs.mkdirSync(work, { recursive: true });
  fs.writeFileSync(path.join(work, 'provision-' + mode + '.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
})().catch(error => { console.error(error.safeMessage || 'Die geschützte AcoustID-Einrichtung konnte nicht abgeschlossen werden. Kein Schlüsselwert wird ausgegeben.'); process.exitCode = 1; });
