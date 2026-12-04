'use strict';
const fs = require('node:fs');
const path = require('node:path');
const C = require('../firebase/functions/studio-contract');
const REQUIRED_FUNCTIONS = ['studioBroadcastAction', 'studioWishAction', 'publishKnuddelsState', 'forwardLiveStudioWishes',
  'getPublicStationState', 'getWishboxStatus', 'getWishStatus', 'submitWish', 'getScheduleEditorAccess',
  'submitModeratorChange', 'manageAccountPermissions', 'listDjAccounts'];
async function pages(request, url, key) {
  const result = []; let pageToken;
  do {
    const target = new URL(url); if (pageToken) target.searchParams.set('pageToken', pageToken);
    const page = await request(target.href); result.push(...(page?.[key] ?? [])); pageToken = page?.nextPageToken;
  } while (pageToken);
  return result;
}
const normalRules = value => value.replace(/\r\n/g, '\n');
async function deploymentInventory(connection) {
  const { request, actor } = connection, project = actor.projectId;
  const result = { capturedAt: new Date().toISOString(), projectId: project, projectNumber: actor.projectNumber,
    operatorHash: actor.principalHash, functions: null, rules: null, indexes: null, ttl: null, currentState: null, unavailable: [] };
  async function safely(name, fn) {
    try { result[name] = await fn(); }
    catch (error) { result.unavailable.push({ area: name, code: /^management_http_\d+$/.test(error.code) ? error.code : 'metadata_unavailable' }); }
  }
  await Promise.all([
    safely('currentState', async () => {
      const db = connection.db;
      const controls = await db.getAll(db.doc(C.PROTOCOL), db.doc('studioMigrationBridge/current'), db.doc('permissionManagement/config'),
        { fieldMask: ['authority', 'frozen', 'migrationId', 'phase', 'sourceNamespace', 'targetReviewComplete', 'ownerUid', 'version'] });
      const [protocol, bridge, owner] = controls.map(x => x.data() ?? {});
      const migrationId = protocol.migrationId ?? bridge.migrationId;
      const run = migrationId ? await db.doc('studioMigrations/' + C.hash(migrationId)).get() : null;
      const collections = ['pendingWishes', 'liveStudioWishes', 'studioMigrations', 'studioImportWishes', 'studioWishAliases', 'studioImportedReceipts'];
      const counts = await Promise.all(collections.map(async name => [name, (await db.collection(name).count().get()).data().count]));
      return { authorityDocumentPresent: controls[0].exists, authority: protocol.authority ?? 'legacy', frozen: protocol.frozen === true,
        targetReviewComplete: protocol.targetReviewComplete === true, bridgePresent: controls[1].exists, bridgePhase: bridge.phase ?? null,
        migrationPresent: run?.exists ?? false, migrationPhase: run?.data()?.phase ?? null,
        migrationHash: migrationId ? C.hash(migrationId) : null, sourceNamespaceHash: bridge.sourceNamespace ? C.hash(bridge.sourceNamespace) : null,
        ownerConfigured: owner.version === 1 && typeof owner.ownerUid === 'string', counts: Object.fromEntries(counts) };
    }),
    safely('functions', async () => {
      const functions = await pages(request, `https://cloudfunctions.googleapis.com/v2/projects/${project}/locations/europe-west3/functions?pageSize=1000`, 'functions');
      return { total: functions.length, missingRequired: REQUIRED_FUNCTIONS.filter(id => !functions.some(x => x.name.split('/').at(-1) === id)),
        items: functions.filter(x => REQUIRED_FUNCTIONS.includes(x.name.split('/').at(-1))).map(x => ({ id: x.name.split('/').at(-1),
          state: x.state, updateTime: x.updateTime ?? null, runtime: x.buildConfig?.runtime,
          codebase: x.labels?.['firebase-functions-codebase'] ?? null,
          firebaseHash: x.labels?.['firebase-functions-hash'] ?? null,
          sourceReferenceHash: x.buildConfig?.source ? C.digest(x.buildConfig.source) : null })).sort((a, b) => a.id.localeCompare(b.id)) };
    }),
    safely('rules', async () => {
      const release = await request(`https://firebaserules.googleapis.com/v1/projects/${project}/releases/cloud.firestore`);
      if (!release?.rulesetName) return { present: false, matchesLocal: false };
      const ruleset = await request('https://firebaserules.googleapis.com/v1/' + release.rulesetName);
      const rules = ruleset?.source?.files?.find(x => x.name === 'firestore.rules') ?? ruleset?.source?.files?.[0];
      const local = fs.readFileSync(path.resolve(__dirname, '../firebase/firestore.rules'), 'utf8');
      return { present: !!rules, updateTime: release.updateTime ?? null,
        rulesetHash: C.hash(release.rulesetName), sourceHash: rules ? C.hash(normalRules(rules.content)) : null,
        localHash: C.hash(normalRules(local)), matchesLocal: !!rules && normalRules(rules.content) === normalRules(local) };
    }),
    safely('indexes', async () => {
      const base = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/collectionGroups/-/indexes`;
      const actual = await pages(request, base, 'indexes');
      const desired = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../firebase/firestore.indexes.json'), 'utf8')).indexes;
      return desired.map(index => {
        const match = actual.find(x => x.name.includes('/collectionGroups/' + index.collectionGroup + '/indexes/')
          && x.queryScope === index.queryScope
          && C.digest(x.fields.filter(f => f.fieldPath !== '__name__')) === C.digest(index.fields));
        return { collectionGroup: index.collectionGroup, fields: index.fields, state: match?.state ?? 'MISSING' };
      });
    }),
    safely('ttl', async () => {
      const fields = await pages(request, `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/collectionGroups/-/fields?filter=indexConfig.usesAncestorConfig%3Dfalse%20OR%20ttlConfig%3A*`, 'fields');
      const desired = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../firebase/firestore.indexes.json'), 'utf8')).fieldOverrides.filter(x => x.ttl);
      return desired.map(x => ({ collectionGroup: x.collectionGroup, fieldPath: x.fieldPath,
        state: fields.find(f => f.name.endsWith('/collectionGroups/' + x.collectionGroup + '/fields/' + x.fieldPath))?.ttlConfig?.state ?? 'MISSING' }));
    }),
  ]);
  // Funktionsnamen/Labels beweisen keinen Byteabgleich der bereitgestellten Bodies.
  result.handlerBodiesVerified = false;
  return result;
}
module.exports = { deploymentInventory, REQUIRED_FUNCTIONS };
