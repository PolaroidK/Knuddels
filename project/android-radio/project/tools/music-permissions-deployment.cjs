const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const auth = require('firebase-tools/lib/auth');
const { verifyDesktopSource } = require('./verify-desktop-source.cjs');
const root = path.resolve(__dirname, '../..');
const work = path.join(root, '../../build/android-radio/music-permissions-deployment');
const project = 'radio-mischwerk', bucket = 'radio-mischwerk.firebasestorage.app';
const stage = process.argv[2];
if (!['before', 'writer', 'after', 'research-before', 'research-after', 'genres-before', 'genres-after'].includes(stage))
  throw Error('Aufruf: music-permissions-deployment.cjs before|writer|after|research-before|research-after|genres-before|genres-after');
const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
const digest = value => createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
const normalize = text => text.replaceAll('\r\n', '\n').trim();

(async () => {
  const account = auth.getProjectDefaultAccount(path.join(root, 'project/firebase'));
  if (!account?.tokens?.refresh_token) throw Error('Die bestehende Firebase-CLI-Anmeldung fehlt.');
  const access = await auth.getAccessToken(account.tokens.refresh_token, []);
  const fetchAuthorized = url => fetch(url, { headers: { Authorization: 'Bearer ' + access.access_token }, signal: AbortSignal.timeout(60000) });
  async function get(url) {
    const response = await fetchAuthorized(url);
    if (!response.ok) throw Error(`Cloudprüfung fehlgeschlagen: HTTP ${response.status}, ${new URL(url).hostname}`);
    return response.json();
  }
  async function pages(url, key, tokenKey = 'nextPageToken') {
    const values = []; let token;
    do {
      const target = new URL(url); if (token) target.searchParams.set('pageToken', token);
      const value = await get(target); values.push(...(value[key] || [])); token = value[tokenKey];
    } while (token);
    return values;
  }
  async function documents(collection) {
    const values = await pages(`https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/${collection}?pageSize=1000`, 'documents');
    values.sort((a, b) => a.name.localeCompare(b.name));
    return { count: values.length, sha256: digest(values), idsSHA256: digest(values.map(value => value.name)),
      latestUpdateTime: values.map(value => value.updateTime).sort().at(-1) ?? null,
      removed: values.filter(value => value.fields?.removed?.booleanValue === true).length };
  }
  const [functions, releases, hosting, permissions, catalog, names, ownerConfig, objects] = await Promise.all([
    pages(`https://cloudfunctions.googleapis.com/v2/projects/${project}/locations/europe-west3/functions?pageSize=100`, 'functions'),
    pages(`https://firebaserules.googleapis.com/v1/projects/${project}/releases?pageSize=100`, 'releases'),
    get(`https://firebasehosting.googleapis.com/v1beta1/sites/${project}/releases?pageSize=1`),
    documents('accountPermissions'), documents('musikredaktion_catalog'), documents('permissionManagement/private/accountNames'),
    get(`https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/permissionManagement/config`),
    pages(`https://storage.googleapis.com/storage/v1/b/${bucket}/o?prefix=musikredaktion_downloads%2F&maxResults=1000&fields=items(name,size,generation,md5Hash,crc32c,updated,timeCreated),nextPageToken`, 'items'),
  ]);
  const ruleState = {};
  for (const [kind, suffix] of [['firestore', '/releases/cloud.firestore'], ['storage', '/releases/firebase.storage/' + bucket]]) {
    const release = releases.find(value => value.name.endsWith(suffix)); assert.ok(release, 'Bereitgestellte Regelquelle fehlt: ' + kind);
    const ruleset = await get('https://firebaserules.googleapis.com/v1/' + release.rulesetName);
    ruleState[kind] = { name: release.name, rulesetName: release.rulesetName, files: ruleset.source.files };
  }
  objects.sort((a, b) => a.name.localeCompare(b.name));
  const state = { at: new Date().toISOString(), digestFormat: 'canonical-v1', functions: functions.map(value => ({ name: value.name.split('/').at(-1), state: value.state,
    updateTime: value.updateTime, runtime: value.buildConfig?.runtime, source: value.buildConfig?.source,
    serviceAccount: value.serviceConfig?.serviceAccountEmail, uri: value.serviceConfig?.uri,
    secrets: value.serviceConfig?.secretEnvironmentVariables ?? [], maxInstances: value.serviceConfig?.maxInstanceCount,
    minInstances: value.serviceConfig?.minInstanceCount ?? 0, concurrency: value.serviceConfig?.maxInstanceRequestConcurrency,
    timeoutSeconds: value.serviceConfig?.timeoutSeconds })).sort((a, b) => a.name.localeCompare(b.name)),
    rules: ruleState, hosting: hosting.releases?.[0], permissions, catalog, names, ownerConfigSHA256: digest(ownerConfig),
    ownerConfigUpdateTime: ownerConfig.updateTime,
    audioObjects: { count: objects.length, bytes: objects.reduce((sum, item) => sum + Number(item.size), 0), sha256: digest(objects),
      latestUpdateTime: objects.map(item => item.updated).sort().at(-1) ?? null } };
  if (stage.startsWith('genres-')) {
    assert.equal(state.functions.length, 31);
    for (const kind of ['firestore', 'storage'])
      assert.equal(normalize(state.rules[kind].files[0].content), normalize(fs.readFileSync(path.join(root, `project/firebase/${kind}.rules`), 'utf8')));
    if (stage === 'genres-after') {
      const original = JSON.parse(fs.readFileSync(path.join(work, 'genres-before.json'), 'utf8'));
      for (const previous of original.functions) {
        const current = state.functions.find(value => value.name === previous.name);
        if (previous.name !== 'syncSharedMusic') assert.deepEqual(current, previous, 'Unbeteiligte Function verändert: ' + previous.name);
        else {
          assert.equal(current.state, 'ACTIVE'); assert.notEqual(current.updateTime, previous.updateTime);
          const configuration = value => Object.fromEntries(Object.entries(value).filter(([key]) => !['updateTime', 'source'].includes(key)));
          assert.deepEqual(configuration(current), configuration(previous), 'Writer-Konfiguration verändert.');
        }
      }
      for (const key of ['rules', 'hosting', 'permissions', 'catalog', 'names', 'ownerConfigSHA256', 'audioObjects'])
        assert.deepEqual(state[key], original[key], 'Produktiver Bestand bei Genre-Korrektur verändert: ' + key);
      if (process.argv.includes('--verify-source')) state.sourceVerifications = { syncSharedMusic:
        await verifyDesktopSource(state.functions.find(value => value.name === 'syncSharedMusic').source,
          fetchAuthorized, path.join(root, 'project/firebase/functions-desktop')) };
    }
  } else if (stage.startsWith('research-')) {
    const original = JSON.parse(fs.readFileSync(path.join(work, stage === 'research-before' ? 'after.json' : 'research-before.json'), 'utf8'));
    const previousFunctions = original.functions;
    for (const previous of previousFunctions) {
      const current = state.functions.find(value => value.name === previous.name);
      assert.equal(current?.updateTime, previous.updateTime, 'Bereits abgenommene Function verändert: ' + previous.name);
    }
    for (const kind of ['firestore', 'storage']) assert.deepEqual(state.rules[kind], original.rules[kind], 'Bereits abgenommene Regeln verändert: ' + kind);
    if (stage === 'research-before') {
      assert.equal(state.functions.length, 30); assert.equal(state.functions.some(value => value.name === 'lookupMusicFingerprint'), false);
    } else {
      assert.equal(state.functions.length, original.functions.length + 1);
      const added = state.functions.find(value => value.name === 'lookupMusicFingerprint');
      assert.equal(added?.state, 'ACTIVE'); assert.equal(added.runtime, 'nodejs22');
      assert.equal(added.serviceAccount, original.functions.find(value => value.name === 'manageAccountPermissions').serviceAccount);
      assert.equal(added.maxInstances, 1); assert.equal(added.minInstances, 0); assert.equal(added.concurrency, 1); assert.equal(added.timeoutSeconds, 30);
      assert.equal(added.secrets.length, 1); assert.equal(added.secrets[0].secret, 'ACOUSTID_APPLICATION_KEY');
      assert.equal(added.secrets[0].key, 'ACOUSTID_APPLICATION_KEY'); assert.equal(added.secrets[0].version, '1');
      for (const key of ['hosting', 'permissions', 'catalog', 'names', 'ownerConfigSHA256', 'audioObjects'])
        assert.deepEqual(state[key], original[key], 'Produktiver Bestand bei Lookup-Bereitstellung verändert: ' + key);
      if (process.argv.includes('--verify-source')) state.sourceVerifications = { lookupMusicFingerprint:
        await verifyDesktopSource(added.source, fetchAuthorized, path.join(root, 'project/firebase/functions-desktop')) };
    }
  } else if (stage === 'before') {
    assert.equal(state.functions.some(value => value.name === 'syncSharedMusic'), false, 'Der neue Endpunkt existiert bereits; Ausgangsstand prüfen.');
    for (const kind of ['firestore', 'storage']) {
      const previous = execFileSync('git', ['show', `HEAD:project/firebase/${kind}.rules`], { cwd: root, encoding: 'utf8' });
      assert.equal(normalize(state.rules[kind].files[0].content), normalize(previous), 'Produktive Regelabweichung vor Umschaltung: ' + kind);
    }
  } else {
    const original = JSON.parse(fs.readFileSync(path.join(work, 'before.json'), 'utf8'));
    const comparisonPath = path.join(work, 'comparison-baseline.json');
    let before = original;
    if (original.digestFormat !== 'canonical-v1') {
      if (fs.existsSync(comparisonPath)) before = JSON.parse(fs.readFileSync(comparisonPath, 'utf8'));
      else {
        // Die erste Aufnahme verwendete JSON-Mapreihenfolge. Ihr Original bleibt erhalten.
        // Rekonstruktion ist nur mit identischen IDs/Mengen und nachweislich vor der
        // ursprünglichen Aufnahme geschriebenen Dokument-/Objektgenerationen zulässig.
        for (const key of ['permissions', 'catalog', 'names']) {
          assert.equal(state[key].count, original[key].count, key);
          assert.equal(state[key].idsSHA256, original[key].idsSHA256, key);
          assert.equal(state[key].removed, original[key].removed, key);
          assert.ok(!state[key].latestUpdateTime || Date.parse(state[key].latestUpdateTime) <= Date.parse(original.at), 'Daten seit Ausgangsaufnahme verändert: ' + key);
        }
        assert.ok(Date.parse(state.ownerConfigUpdateTime) <= Date.parse(original.at), 'Inhaberbindung seit Ausgangsaufnahme verändert.');
        assert.equal(state.audioObjects.count, original.audioObjects.count);
        assert.equal(state.audioObjects.bytes, original.audioObjects.bytes);
        assert.ok(objects.every(item => Date.parse(item.updated) <= Date.parse(original.at) && Date.parse(item.timeCreated) <= Date.parse(original.at)), 'Audio seit Ausgangsaufnahme verändert.');
        before = { ...original, digestFormat: 'canonical-v1', canonicalRecovery: { reason: 'Ungeordnete JSON-Maps der ersten Aufnahme',
          originalAt: original.at, originalSHA256: digest(original), allStoredVersionsPredateOriginalCapture: true },
          permissions: state.permissions, catalog: state.catalog, names: state.names, ownerConfigSHA256: state.ownerConfigSHA256,
          ownerConfigUpdateTime: state.ownerConfigUpdateTime, audioObjects: state.audioObjects };
        fs.writeFileSync(comparisonPath, JSON.stringify(before, null, 2));
      }
    }
    const selected = stage === 'writer' ? ['syncSharedMusic'] : ['syncSharedMusic', 'manageAccountPermissions'];
    for (const value of state.functions) {
      if (!selected.includes(value.name)) assert.equal(value.updateTime, before.functions.find(previous => previous.name === value.name)?.updateTime, 'Unbeteiligte Function verändert: ' + value.name);
    }
    assert.equal(state.functions.length, before.functions.length + 1, 'Erwartet wird genau eine zusätzliche Function.');
    for (const name of selected) {
      const current = state.functions.find(value => value.name === name); assert.equal(current?.state, 'ACTIVE', name);
      assert.equal(current.runtime, 'nodejs22', name);
      if (name === 'manageAccountPermissions') assert.notEqual(current.updateTime, before.functions.find(value => value.name === name)?.updateTime);
    }
    assert.deepEqual(state.hosting, before.hosting, 'Hosting wurde verändert.');
    assert.deepEqual(state.permissions, before.permissions, 'Vorhandene Rechtezuordnungen wurden verändert.');
    assert.deepEqual(state.names, before.names, 'Private Kontonamen wurden verändert.');
    assert.equal(state.ownerConfigSHA256, before.ownerConfigSHA256, 'Inhaberbindung wurde verändert.');
    assert.deepEqual(state.catalog, before.catalog, 'Der Katalog wurde während der gezielten Bereitstellung verändert.');
    assert.deepEqual(state.audioObjects, before.audioObjects, 'Musikobjekte wurden während der Bereitstellung verändert.');
    for (const kind of ['firestore', 'storage']) {
      const expected = stage === 'writer' ? before.rules[kind].files[0].content : fs.readFileSync(path.join(root, `project/firebase/${kind}.rules`), 'utf8');
      assert.equal(normalize(state.rules[kind].files[0].content), normalize(expected), 'Bereitgestellte Regeln weichen ab: ' + kind);
    }
    if (process.argv.includes('--verify-source')) {
      state.sourceVerifications = {};
      for (const name of selected)
        state.sourceVerifications[name] = await verifyDesktopSource(state.functions.find(value => value.name === name).source,
          fetchAuthorized, path.join(root, 'project/firebase/functions-desktop'));
    }
  }
  fs.mkdirSync(work, { recursive: true });
  const target = path.join(work, stage + '.json');
  if (['before', 'research-before', 'genres-before'].includes(stage) && fs.existsSync(target)) throw Error('Ein vorhandener Ausgangsnachweis wird nicht überschrieben.');
  fs.writeFileSync(target, JSON.stringify(state, null, 2));
  console.log(JSON.stringify({ stage, functions: state.functions.length, permissionAssignments: permissions.count,
    catalogDocuments: catalog.count, musicObjects: objects.length, musicBytes: state.audioObjects.bytes, verified: true }));
})().catch(error => { console.error(error.message); process.exitCode = 1; });
