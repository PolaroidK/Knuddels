'use strict';
const TOOLS = require('node:path').resolve(__dirname, '../..');
// Ausschließlich neue Schutzfälle des Betreiberadapters; kein Produktivtest und keine Gesamtsuite.
const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { createRequire } = require('node:module');
const admin = createRequire(path.resolve(TOOLS, '../firebase/functions-publish/package.json'));
const { initializeApp, deleteApp } = admin('firebase-admin/app');
const { getFirestore, Timestamp } = admin('firebase-admin/firestore');
const { getAuth } = admin('firebase-admin/auth');
const C = require('../../../firebase/functions/studio-contract');
const { createQueue } = require('../../../firebase/functions/studio-queue');
const { createMigration } = require('../../../firebase/functions/studio-migration');
const { createOperator, codeDigest, ROOT_THREAD } = require('../../studio-operator.cjs');
const { verifyCentralOwner, connectProduction } = require('../../studio-operator-cloud.cjs');
const { verifyDelegation, verifyJobApproval, phaseApprovalFromJob } = require('../../studio-operator-approval.cjs');
const { REQUIRED_FUNCTIONS } = require('../../studio-operator-inventory.cjs');
const { fileProof, backupOriginals, validateDestination } = require('../../studio-operator-backup.cjs');
let app, db, auth, actor, operator, inputs, deployed, nativeChunk, binding;
const projectId = 'demo-studio-operator-guard';
const migrationId = 'synthetic-operator-migration', sourceNamespace = 'synthetic-operator-source';
const intent = operation => ({ projectId, operation, migrationId, sourceNamespace, resumeOf: null });
before(async () => {
  if (process.env.GCLOUD_PROJECT !== projectId || process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:18380'
      || process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:19319') throw Error('Nur eigene neue Operator-Demoumgebung zulässig');
  app = initializeApp({ projectId }, 'operator-guard-tests'); db = getFirestore(app); auth = getAuth(app);
  try { await auth.getUser('operator-owner'); } catch { await auth.createUser({ uid: 'operator-owner', email: 'owner@operator.example.invalid', emailVerified: true }); }
});
beforeEach(async () => {
  const reset = await fetch(`http://127.0.0.1:18380/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: 'DELETE' });
  assert.equal(reset.status, 200);
  await auth.updateUser('operator-owner', { disabled: false, emailVerified: true });
  await db.doc('permissionManagement/config').set({ version: 1, ownerUid: 'operator-owner' });
  const target = db.doc('users/operator-owner/profiles/account/djAccess/server');
  const targetData = { host: '127.0.0.1', port: 19990, tls: false, moderatorId: '1', mountpoint: '/dj01', password: 'synthetic-private-password' };
  await target.set(targetData);
  binding = { uid: 'operator-owner', targetBindingRevision: C.targetVersion(await target.get()), targetHash: C.targetHash(targetData), approved: true };
  actor = { projectId, projectNumber: 'synthetic-operator-number', databaseId: '(default)', environment: 'emulator', principalHash: C.hash('synthetic-google-operator') };
  deployed = { functions: { missingRequired: [], items: REQUIRED_FUNCTIONS.map(id => ({ id, state: 'ACTIVE',
    updateTime: '2026-11-17T19:00:00Z', sourceReferenceHash: C.hash('synthetic:' + id) })) },
  rules: { matchesLocal: true }, indexes: [{ state: 'READY' }], ttl: [{ state: 'ACTIVE' }], unavailable: [] };
  const base = { schemaVersion: 1, environment: 'emulator', projectId, projectNumber: actor.projectNumber };
  inputs = { deployment: { ...base, checkedAt: Date.now(), sourceDigest: codeDigest(), handlerBodiesVerified: true, functions: deployed.functions.items },
    targets: { ...base, migrationId, bindings: [binding] } };
  operator = createOperator({ db, Timestamp, actor, inventory: async () => deployed,
    assertWriter: ({ intent: operationIntent, delegation, sourceDigest }) => delegation
      ? verifyDelegation(delegation, actor, operationIntent, sourceDigest)
      : verifyCentralOwner(db, auth, 'owner@operator.example.invalid') });
  nativeChunk = { contractVersion: 2, migrationId, sourceNamespace, sourceRevision: 'synthetic-original-revision', chunkIndex: 0,
    finalChunk: true, wishes: [{ submissionId: 'knuddels:operator-original', ownerKey: C.hash('synthetic-native-owner'), origin: null,
      text: 'Original – Wünsche äöü', displayName: null, state: 'queued', position: 1, received: false, arrivalSequence: 1, wishRevision: 1 }],
    aliases: [{ alias: 'synthetic-original-alias', submissionId: 'knuddels:operator-original' }], receipts: [], approvedTargetBindings: [] };
});
after(async () => { await db.terminate(); await deleteApp(app); });
const approval = plan => ({ ...plan.approvalTemplate, approved: true, approvedAt: Date.now(), expiresAt: Date.now() + 300000,
  decision: { threadId: ROOT_THREAD, messageId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' } });
async function execute(operation) {
  const proposal = await operator.plan(intent(operation), inputs);
  assert.deepEqual(proposal.blockers, [], operation + ':' + JSON.stringify(proposal.blockers));
  return operator.apply(intent(operation), inputs, approval(proposal), operation);
}
async function imported() {
  await execute('prepare');
  const migration = createMigration({ db, Timestamp, queue: createQueue({ db, Timestamp }) });
  await migration.importChunk(nativeChunk);
  inputs.manifest = { schemaVersion: 1, environment: 'emulator', projectId, projectNumber: actor.projectNumber,
    migrationId, sourceNamespace, sourceRevision: nativeChunk.sourceRevision, reviewedOriginalSnapshot: true,
    chunks: [{ chunkIndex: 0, digest: C.digest(nativeChunk) }] };
}
test('Vorschau bleibt schreibfrei und enthält weder Originaltexte noch Zugangsdaten oder rohe Kontokennungen', async () => {
  await db.doc('pendingWishes/synthetic-private').set({ text: 'Niemals im Plan ausgeben', uid: 'private-listener' });
  const before = await db.collection('studioOperatorApprovals').count().get();
  const proposal = await operator.plan(intent('prepare'), inputs);
  assert.equal(proposal.ready, true);
  const serialized = JSON.stringify(proposal);
  for (const privateValue of ['Niemals im Plan ausgeben', 'private-listener', 'synthetic-private-password', 'operator-owner'])
    assert.equal(serialized.includes(privateValue), false);
  assert.equal((await db.doc('studioMigrationBridge/current').get()).exists, false);
  assert.equal((await db.collection('studioOperatorApprovals').count().get()).data().count, before.data().count);
});
test('Produktiv-CLI lehnt Demoziel und vorhandene Emulatorvariablen vor jeder Anmeldung ab', async () => {
  const { spawnSync } = require('node:child_process');
  const child = spawnSync(process.execPath, [path.join(TOOLS, 'studio-operator.cjs'), '--project', projectId, '--metadata'], { encoding: 'utf8' });
  assert.notEqual(child.status, 0); assert.match(child.stderr, /explicit_production_project_required/);
  await assert.rejects(connectProduction(), { code: 'ambiguous_credentials' });
  await assert.rejects(operator.plan({ ...intent('prepare'), projectId: 'radio-mischwerk' }, inputs), { code: 'operator_project_mismatch' });
});
test('Standard-Inhaberbindung und Kontosperre verhindern nicht delegierten Schreibzugriff', async () => {
  await verifyCentralOwner(db, auth, 'owner@operator.example.invalid');
  await assert.rejects(verifyCentralOwner(db, auth, 'other@operator.example.invalid'), { code: 'operator_owner_unverified' });
  await auth.updateUser('operator-owner', { disabled: true });
  const p = await operator.plan(intent('prepare'), inputs);
  await assert.rejects(operator.apply(intent('prepare'), inputs, approval(p), 'prepare'), { code: 'operator_owner_unverified' });
  assert.equal((await db.doc('studioMigrationBridge/current').get()).exists, false);
});
test('Ausdrückliche Delegation bindet Operator, Projekt, Job, Quelle und einzelne Phase ohne Kontoänderung', async () => {
  const delegation = { schemaVersion: 1, approved: true, environment: 'emulator', projectId, projectNumber: actor.projectNumber,
    principalHash: actor.principalHash, migrationId, sourceNamespace, sourceDigest: codeDigest(), operations: ['prepare'],
    approvedAt: Date.now(), expiresAt: Date.now() + 600000,
    decision: { threadId: ROOT_THREAD, messageId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' } };
  for (const bad of [{ ...delegation, approved: false }, { ...delegation, projectId: 'radio-mischwerk' },
    { ...delegation, projectNumber: 'other' }, { ...delegation, principalHash: C.hash('other') }, { ...delegation, migrationId: 'other' },
    { ...delegation, sourceNamespace: 'other' }, { ...delegation, sourceDigest: C.hash('other') },
    { ...delegation, operations: ['activate'] }, { ...delegation, expiresAt: Date.now() - 1 },
    { ...delegation, decision: { ...delegation.decision, threadId: 'other' } }])
    assert.throws(() => verifyDelegation(bad, actor, intent('prepare'), codeDigest()), { code: 'operator_delegation_invalid' });
  inputs.delegation = delegation;
  await auth.updateUser('operator-owner', { disabled: true });
  await execute('prepare');
  assert.equal((await db.doc('permissionManagement/config').get()).data().ownerUid, 'operator-owner');
  const audits = await db.collection('studioOperatorApprovals').get();
  assert.equal(audits.docs[0].data().writerAuthorization, 'explicit_owner_delegation');
});
test('Fehlende, abgelaufene, fremde oder fachlich abweichende Phasenfreigabe schreibt nichts', async () => {
  const p = await operator.plan(intent('prepare'), inputs), a = approval(p);
  for (const invalid of [undefined, { ...a, approved: false }, { ...a, expiresAt: Date.now() - 1 },
    { ...a, principalHash: C.hash('other') }, { ...a, projectNumber: 'other' }, { ...a, sourceDigest: C.hash('changed') },
    { ...a, operation: 'activate' }, { ...a, decision: { ...a.decision, threadId: 'other' } }])
    await assert.rejects(operator.apply(intent('prepare'), inputs, invalid, 'prepare'), { code: 'approval_missing_expired_or_changed' });
  await assert.rejects(operator.apply(intent('prepare'), inputs, a, 'activate'), { code: 'phase_confirmation_required' });
  assert.equal((await db.collection('studioOperatorApprovals').count().get()).data().count, 0);
});
test('Deployment-, Originalmanifest- und Zieländerungen sperren die jeweilige Phase', async () => {
  deployed.functions.missingRequired = ['studioBroadcastAction'];
  assert.ok((await operator.plan(intent('prepare'), inputs)).blockers.includes('deployment_not_ready'));
  deployed.functions.missingRequired = [];
  const p = await operator.plan(intent('prepare'), inputs);
  await db.doc(C.PROTOCOL).set({ authority: 'legacy', frozen: false });
  await assert.rejects(operator.apply(intent('prepare'), inputs, approval(p), 'prepare'), { code: 'approval_missing_expired_or_changed' });
  await imported();
  inputs.manifest.chunks[0].digest = C.hash('wrong-original');
  assert.ok((await operator.plan(intent('freeze'), inputs)).blockers.includes('original_manifest_unproved'));
  inputs.manifest.chunks[0].digest = C.digest(nativeChunk);
  await execute('freeze'); await execute('stagePending');
  inputs.targets.bindings[0].approved = false;
  assert.ok((await operator.plan(intent('reviewTargets'), inputs)).blockers.includes('target_review_required'));
});
test('Jede erfolgreiche Phase verbraucht genau eine Freigabe und ersetzt keine spätere Phase', async () => {
  const p = await operator.plan(intent('prepare'), inputs), a = approval(p);
  await operator.apply(intent('prepare'), inputs, a, 'prepare');
  assert.equal((await db.doc('studioOperatorApprovals/' + a.approvalId).get()).data().state, 'complete');
  assert.equal((await db.doc('studioOperator/control').get()).exists, false);
  await assert.rejects(operator.apply(intent('prepare'), inputs, a, 'prepare'), { code: 'approval_missing_expired_or_changed' });
  assert.ok((await operator.plan(intent('activate'), inputs)).blockers.includes('verified_freeze_required'));
});
test('Ein Jobentscheid autorisiert mehrere gebundene Phasen ohne neue menschliche Entscheidung', async () => {
  await imported();
  const job = { schemaVersion: 1, approved: true, environment: 'emulator', purpose: 'migration-job', projectId,
    projectNumber: actor.projectNumber, principalHash: actor.principalHash, migrationId, sourceNamespace,
    sourceDigest: codeDigest(), operations: ['freeze', 'stagePending'], approvedAt: Date.now(), expiresAt: Date.now() + 600000,
    sourceManifestDigest: C.digest(inputs.manifest), targetReviewDigest: C.digest(inputs.targets),
    decision: { threadId: ROOT_THREAD, messageId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' } };
  inputs.jobApproval = job;
  const prospective = { ...job, sourceManifestDigest: null, sourceManifestPolicy: 'verified-native-original' };
  assert.doesNotThrow(() => verifyJobApproval(prospective, actor, intent('freeze'), codeDigest(), inputs));
  assert.throws(() => verifyJobApproval({ ...prospective, sourceManifestPolicy: 'anything' }, actor, intent('freeze'), codeDigest(), inputs), { code: 'migration_job_approval_changed' });
  for (const phase of ['freeze', 'stagePending']) {
    const p = await operator.plan(intent(phase), inputs);
    assert.equal(p.ready, true);
    const a = phaseApprovalFromJob(job, p, actor, inputs);
    assert.deepEqual(a.decision, job.decision);
    await operator.apply(intent(phase), inputs, a, phase);
  }
  assert.ok((await operator.plan(intent('activate'), inputs)).blockers.includes('migration_job_approval_changed'));
  const p = await operator.plan(intent('stagePending'), inputs);
  assert.throws(() => phaseApprovalFromJob({ ...job, sourceManifestDigest: C.hash('other') }, p, actor, inputs), { code: 'migration_job_approval_changed' });
});
test('Verweigerte IAM-Prüfung erreicht weder Fachkern noch Audit-Schreibzugriff', async () => {
  const denied = createOperator({ db, Timestamp, actor, inventory: async () => deployed,
    assertWriter: async () => { throw Object.assign(new Error('operator_iam_denied'), { code: 'operator_iam_denied' }); } });
  const p = await denied.plan(intent('prepare'), inputs);
  await assert.rejects(denied.apply(intent('prepare'), inputs, approval(p), 'prepare'), { code: 'operator_iam_denied' });
  assert.equal((await db.doc('studioMigrationBridge/current').get()).exists, false);
  assert.equal((await db.collection('studioOperatorApprovals').count().get()).data().count, 0);
});
test('Installieren verlangt Originalbackup; eigener isolierter Ablauf erhält es vor atomarem Cutover', async () => {
  await db.doc('pendingWishes/operator-pending').set({ uid: 'synthetic-listener', text: 'Unverändertes Firebaseoriginal – ß', displayName: null,
    origin: 'web', createdAt: Timestamp.now(), deliveryDeadlineAt: Timestamp.fromMillis(Date.now() + 120000) });
  await db.doc('wishOwners/operator-pending').set({ uid: 'synthetic-listener', state: 'pending', createdAt: Timestamp.now() });
  await db.doc('liveStudioWishes/' + C.hash('knuddels:operator-original')).set({ submissionId: 'knuddels:operator-original', text: 'Alte Originalprojektion', state: 'queued', active: true });
  await imported(); await execute('freeze'); await execute('stagePending'); await execute('reviewTargets');
  assert.ok((await operator.plan(intent('install'), inputs)).blockers.includes('original_backup_required'));
  const file = path.resolve(TOOLS, '../../../build/android-radio/studio-operator-private/isolated-' + randomUUID() + '/originals.jsonl');
  inputs.backupDestination = file;
  await execute('backup');
  assert.match(fs.readFileSync(file, 'utf8'), /Unverändertes Firebaseoriginal – ß/);
  inputs.backup = await fileProof(file); delete inputs.backupDestination;
  await execute('install'); await execute('verify'); await execute('activate');
  assert.equal((await db.doc(C.PROTOCOL).get()).data().authority, 'studio');
  assert.equal((await db.doc('pendingWishes/operator-pending').get()).exists, false);
  assert.match(fs.readFileSync(file, 'utf8'), /Unverändertes Firebaseoriginal – ß/);
  assert.equal((await db.doc('station/current').get()).data().wishboxOpen, false);
  assert.equal((await db.collection('studioOperatorApprovals').count().get()).data().count, 8);
});
test('Teilabbruch sperrt andere Operatoren und öffnet keine automatische Wiederholung', async () => {
  await imported(); await execute('freeze'); await execute('stagePending'); await execute('reviewTargets');
  const file = path.resolve(TOOLS, '../../../build/android-radio/studio-operator-private/isolated-' + randomUUID() + '/existing.jsonl');
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, 'bestehender Originalbeleg');
  inputs.backupDestination = file;
  const p = await operator.plan(intent('backup'), inputs);
  await assert.rejects(operator.apply(intent('backup'), inputs, approval(p), 'backup'));
  const lock = (await db.doc('studioOperator/control').get()).data();
  assert.equal(lock.state, 'failed'); assert.equal(fs.readFileSync(file, 'utf8'), 'bestehender Originalbeleg');
  assert.ok((await operator.plan(intent('install'), inputs)).blockers.includes('operator_locked'));
  assert.equal((await db.doc(C.PROTOCOL).get()).data().authority, 'legacy');
});
test('Geänderte Ziele und veraltete Originalbackups sperren die Installation', async () => {
  await imported(); await execute('freeze'); await execute('stagePending'); await execute('reviewTargets');
  const file = path.resolve(TOOLS, '../../../build/android-radio/studio-operator-private/isolated-' + randomUUID() + '/originals.jsonl');
  inputs.backupDestination = file; await execute('backup');
  inputs.backup = await fileProof(file); delete inputs.backupDestination;
  await db.doc('pendingWishes/new-unexpected-original').set({ text: 'Unerwartete neue Originalzeile' });
  assert.ok((await operator.plan(intent('install'), inputs)).blockers.includes('original_backup_stale'));
  const target = db.doc('users/operator-owner/profiles/account/djAccess/server');
  await target.update({ port: 19991 });
  inputs.targets.bindings[0] = { ...binding, targetBindingRevision: C.targetVersion(await target.get()), targetHash: C.targetHash((await target.get()).data()) };
  assert.ok((await operator.plan(intent('install'), inputs)).blockers.includes('stored_target_review_changed'));
});
test('Originalbackup lehnt Pfadausbruch und Junctionumleitung vor Dateianlage ab', async () => {
  assert.throws(() => validateDestination(path.resolve(TOOLS, '../../../build/android-radio/outside-backup.jsonl')), { code: 'private_artifact_protection_required' });
  const outside = path.resolve(TOOLS, '../../../build/android-radio/studio-operator-guard/junction-target-' + randomUUID());
  const link = path.resolve(TOOLS, '../../../build/android-radio/studio-operator-private/junction-' + randomUUID());
  fs.mkdirSync(outside, { recursive: true }); fs.mkdirSync(path.dirname(link), { recursive: true });
  fs.symlinkSync(outside, link, 'junction');
  await assert.rejects(backupOriginals(db, path.join(link, 'must-not-exist.jsonl'), {}), { code: 'private_artifact_protection_required' });
  assert.equal(fs.existsSync(path.join(outside, 'must-not-exist.jsonl')), false);
  // Ausschließlich den gerade erstellten Testlink entfernen; Ziel und Originalbelege bleiben erhalten.
  fs.unlinkSync(link);
});
test('Zielvorschau enthält nur erforderliche Zielfelder und erteilt keine automatische Freigabe', async () => {
  const { writeTargetReview } = require('../../studio-operator-targets.cjs');
  const file = path.resolve(TOOLS, '../../../build/android-radio/studio-operator-private/isolated-' + randomUUID() + '/targets.json');
  const result = await writeTargetReview(db, actor, migrationId, file);
  const raw = fs.readFileSync(file, 'utf8'), review = JSON.parse(raw);
  assert.equal(result.targets, 1); assert.equal(result.approved, false); assert.equal(raw.includes('synthetic-private-password'), false);
  assert.equal(review.bindings[0].uid, 'operator-owner'); assert.equal(review.bindings[0].approved, false);
  assert.deepEqual(Object.keys(review.bindings[0].target).sort(), ['host', 'moderatorId', 'mountpoint', 'port', 'tls']);
  assert.equal((await db.doc('studioMigrationBridge/current').get()).exists, false);
});
