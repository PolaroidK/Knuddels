'use strict';
// Privates Betreiberwerkzeug. Standardmäßig ausschließlich Vorschau, kein öffentlicher Endpunkt.
const fs = require('node:fs');
const path = require('node:path');
const C = require('../firebase/functions/studio-contract');
const { createQueue } = require('../firebase/functions/studio-queue');
const { createMigration } = require('../firebase/functions/studio-migration');
const { REQUIRED_FUNCTIONS } = require('./studio-operator-inventory.cjs');
const OPERATIONS = ['prepare', 'freeze', 'stagePending', 'reviewTargets', 'backup', 'install', 'verify', 'activate'];
const { ROOT_THREAD } = require('./studio-operator-approval.cjs');
const LOCK = 'studioOperator/control';
const reject = code => { throw Object.assign(new Error(code), { code }); };
const version = snap => snap.exists ? C.targetVersion(snap) : null;
const readJson = file => file ? JSON.parse(fs.readFileSync(path.resolve(file), 'utf8')) : null;
function codeDigest() {
  const root = path.resolve(__dirname, '..'), files = [];
  for (const folder of ['functions', 'functions-publish', 'functions-read', 'functions-desktop']) {
    for (const name of fs.readdirSync(path.join(root, 'firebase', folder)))
      if (name.endsWith('.js') || ['package.json', 'package-lock.json'].includes(name)) files.push('firebase/' + folder + '/' + name);
  }
  files.push('firebase/firebase.json', 'firebase/firestore.rules', 'firebase/firestore.indexes.json');
  files.push('tools/verify-studio-deployment.cjs');
  for (const name of fs.readdirSync(__dirname)) if (/^studio-operator(?:-[a-z]+)?\.cjs$/.test(name)) files.push('tools/' + name);
  return C.digest(files.sort().map(file => [file, C.hash(fs.readFileSync(path.join(root, file)))]));
}
function validateIntent(intent, actor) {
  if (actor.environment === 'production' ? actor.projectId !== 'radio-mischwerk' || actor.projectNumber !== '164723186428'
    : actor.environment !== 'emulator' || !/^demo-studio-operator-/.test(actor.projectId)) reject('operator_project_mismatch');
  if (!OPERATIONS.includes(intent.operation) || !C.text(intent.migrationId, 128) || intent.migrationId.includes('/')
      || !C.text(intent.sourceNamespace, 128) || intent.sourceNamespace.includes('/')) reject('invalid_operator_intent');
  if (intent.projectId !== actor.projectId || actor.databaseId !== '(default)' || !actor.projectNumber || !C.OWNER.test(actor.principalHash)) reject('operator_project_mismatch');
}
async function fingerprint(query) {
  const hash = require('node:crypto').createHash('sha256'); let after, count = 0;
  for (;;) {
    let pageQuery = query.orderBy('__name__').select().limit(100);
    if (after) pageQuery = pageQuery.startAfter(after);
    const page = await pageQuery.get();
    for (const doc of page.docs) { hash.update(C.canonical([doc.ref.path, version(doc)]) + '\n'); count++; }
    if (page.size < 100) break; after = page.docs.at(-1);
  }
  return { count, digest: hash.digest('hex') };
}
function createOperator({ db, Timestamp, actor, assertWriter, inventory, now = Date.now }) {
  const queue = createQueue({ db, Timestamp }), migration = createMigration({ db, Timestamp, queue, now });
  async function observe(intent) {
    const runPath = 'studioMigrations/' + C.hash(intent.migrationId);
    const paths = [C.PROTOCOL, 'studioMigrationBridge/current', runPath, LOCK, 'permissionManagement/config',
      'studioOperatorBackups/' + C.hash(intent.migrationId)];
    const controls = await Promise.all(paths.map(x => db.doc(x).get()));
    const [protocol, bridge, run, lock] = controls.map(x => x.data() ?? null);
    const chunks = await db.doc(runPath).collection('chunks').orderBy('chunkIndex').get();
    const access = await db.collectionGroup('djAccess').select('host', 'port', 'tls', 'mountpoint', 'moderatorId').get();
    const targets = access.docs.filter(x => /^users\/[^/]+\/profiles\/account\/djAccess\/server$/.test(x.ref.path)).map(x => {
      let targetHash = null; try { targetHash = C.targetHash(x.data()); } catch {}
      return { uid: x.ref.path.split('/')[1], path: x.ref.path, version: version(x), targetHash };
    }).sort((a, b) => a.path.localeCompare(b.path));
    const targetApprovals = await Promise.all(targets.map(async t => ({ accountHash: C.hash(t.uid),
      approvedVersion: (await db.doc(runPath).collection('targets').doc(t.uid).get()).data()?.targetBindingRevision ?? null })));
    const [pending, canonical, staged, aliases, receipts] = await Promise.all([
      fingerprint(db.collection('pendingWishes')), fingerprint(db.collection('liveStudioWishes')),
      fingerprint(db.collection('studioImportWishes').where('migrationId', '==', intent.migrationId)),
      fingerprint(db.collection('studioWishAliases').where('migrationId', '==', intent.migrationId)),
      fingerprint(db.collection('studioImportedReceipts').where('migrationId', '==', intent.migrationId)),
    ]);
    return { controls, protocol, bridge, run, lock, backup: controls[5].data() ?? null, targets, chunks: chunks.docs.map(x => x.data()),
      summary: { controls: paths.map((p, i) => ({ path: p, version: version(controls[i]) })),
        authority: protocol?.authority ?? 'legacy', frozen: protocol?.frozen === true,
        bridgePhase: bridge?.phase ?? null, migrationPhase: run?.phase ?? null,
        chunks: chunks.docs.map(x => ({ index: x.data().chunkIndex, digest: x.data().digest, state: x.data().state, final: x.data().finalChunk })),
        pending, canonical, staged, aliases, receipts,
        targets: targets.map(x => ({ accountHash: C.hash(x.uid), version: x.version, targetHash: x.targetHash })), targetApprovals,
        lock: lock ? { approvalId: lock.approvalId, operation: lock.operation, state: lock.state } : null } };
  }
  function proofChecks(intent, observed, inputs, deployed) {
    const blockers = [];
    if (inputs.delegation) {
      try { require('./studio-operator-approval.cjs').verifyDelegation(inputs.delegation, actor, intent, codeDigest(), now()); }
      catch { blockers.push('operator_delegation_invalid'); }
    }
    if (inputs.jobApproval) {
      try { require('./studio-operator-approval.cjs').verifyJobApproval(inputs.jobApproval, actor, intent, codeDigest(), inputs, now()); }
      catch { blockers.push('migration_job_approval_changed'); }
    }
    const bound = value => value?.schemaVersion === 1 && value.environment === actor.environment
      && value.projectId === actor.projectId && value.projectNumber === actor.projectNumber;
    const deployment = inputs.deployment;
    if (!bound(deployment) || deployment.sourceDigest !== codeDigest() || deployment.handlerBodiesVerified !== true
        || !Number.isSafeInteger(deployment.checkedAt) || now() - deployment.checkedAt < 0 || now() - deployment.checkedAt > 86400000)
      blockers.push('deployment_proof_required');
    if (deployed.unavailable?.length || deployed.functions?.missingRequired?.length || !deployed.rules?.matchesLocal
        || !deployed.indexes?.every(x => x.state === 'READY') || !deployed.ttl?.every(x => x.state === 'ACTIVE')) blockers.push('deployment_not_ready');
    if (!Array.isArray(deployment?.functions) || !REQUIRED_FUNCTIONS.every(id => {
      const actual = deployed.functions?.items?.find(x => x.id === id), proof = deployment?.functions?.find(x => x.id === id);
      return actual?.state === 'ACTIVE' && actual.updateTime && actual.sourceReferenceHash && proof?.updateTime === actual.updateTime
        && proof?.sourceReferenceHash === actual.sourceReferenceHash;
    })) blockers.push('deployed_handler_revision_unproved');
    if (observed.protocol?.authority === 'studio' || observed.protocol?.migrationId && observed.protocol.migrationId !== intent.migrationId)
      blockers.push('authority_conflict');
    if (observed.protocol?.authority && observed.protocol.authority !== 'legacy') blockers.push('authority_conflict');
    if (observed.bridge && (observed.bridge.migrationId !== intent.migrationId || observed.bridge.sourceNamespace !== intent.sourceNamespace)) blockers.push('bridge_conflict');
    if (observed.run && observed.run.sourceNamespace !== intent.sourceNamespace) blockers.push('source_conflict');
    if (observed.lock && !(intent.resumeOf === observed.lock.approvalId && observed.lock.state === 'failed'
        && observed.lock.operation === intent.operation && observed.lock.intentDigest === C.digest({ ...intent, resumeOf: null }))) blockers.push('operator_locked');
    if (intent.operation !== 'prepare') {
      const manifest = inputs.manifest;
      if (!bound(manifest) || manifest.migrationId !== intent.migrationId || manifest.sourceNamespace !== intent.sourceNamespace
          || manifest.sourceRevision !== observed.run?.sourceRevision || manifest.reviewedOriginalSnapshot !== true
          || !Array.isArray(manifest.chunks) || !manifest.chunks.length
          || C.digest(manifest.chunks) !== C.digest(observed.chunks.map(x => ({ chunkIndex: x.chunkIndex, digest: x.digest })))) blockers.push('original_manifest_unproved');
      if (!observed.chunks.length || observed.chunks.some((x, i) => x.state !== 'complete' || x.chunkIndex !== i
          || x.finalChunk !== (i === observed.chunks.length - 1))) blockers.push('import_incomplete');
    }
    if (intent.operation === 'prepare' && (observed.run || observed.protocol?.frozen)) blockers.push('migration_already_started');
    if (intent.operation === 'freeze' && observed.run?.phase !== 'importing') blockers.push('phase_conflict');
    if (['stagePending', 'reviewTargets', 'backup', 'install', 'verify'].includes(intent.operation)
        && (observed.run?.phase !== 'frozen' || !observed.protocol?.frozen || observed.protocol.migrationId !== intent.migrationId)) blockers.push('freeze_required');
    if (['backup', 'install', 'verify', 'activate'].includes(intent.operation) && observed.run?.pendingFirebaseComplete !== true) blockers.push('pending_import_required');
    if (intent.operation === 'activate' && (observed.run?.phase !== 'verified' || !observed.run.targetReviewComplete
        || !observed.protocol?.frozen || observed.protocol.migrationId !== intent.migrationId)) blockers.push('verified_freeze_required');
    if (['reviewTargets', 'backup', 'install', 'verify', 'activate'].includes(intent.operation)) {
      const review = inputs.targets;
      if (!bound(review) || review.migrationId !== intent.migrationId || !Array.isArray(review.bindings)
          || review.bindings.length !== observed.targets.length || new Set(review.bindings.map(x => x.uid)).size !== observed.targets.length
          || !observed.targets.every(t => t.targetHash && review.bindings.some(b => b.uid === t.uid && b.approved === true
            && b.targetBindingRevision === t.version && b.targetHash === t.targetHash))) blockers.push('target_review_required');
    }
    if (['backup', 'install', 'verify', 'activate'].includes(intent.operation)
        && !observed.summary.targets.every(t => observed.summary.targetApprovals.some(a => a.accountHash === t.accountHash
          && a.approvedVersion === t.version))) blockers.push('stored_target_review_changed');
    if (intent.operation === 'backup') {
      try { require('./studio-operator-backup.cjs').validateDestination(inputs.backupDestination); }
      catch { blockers.push('private_backup_destination_required'); }
    }
    if (['install', 'verify', 'activate'].includes(intent.operation)
        && (!observed.backup || inputs.backup?.artifactHash !== observed.backup.artifactHash
          || inputs.backup?.bytes !== observed.backup.bytes)) blockers.push('original_backup_required');
    if (intent.operation === 'install' && observed.backup
        && (C.digest(observed.backup.pending) !== C.digest(observed.summary.pending)
          || C.digest(observed.backup.canonical) !== C.digest(observed.summary.canonical))) blockers.push('original_backup_stale');
    return [...new Set(blockers)];
  }
  async function plan(intent, inputs = {}) {
    validateIntent(intent, actor);
    const observed = await observe(intent), deployed = await inventory();
    const inputDigests = Object.fromEntries(['deployment', 'manifest', 'targets', 'backup', 'backupDestination', 'delegation', 'jobApproval'].map(key => [key, inputs[key] ? C.digest(inputs[key]) : null]));
    const payload = { schemaVersion: 1, projectId: actor.projectId, projectNumber: actor.projectNumber, databaseId: actor.databaseId,
      principalHash: actor.principalHash, intent, sourceDigest: codeDigest(), snapshot: observed.summary, inputDigests,
      deploymentDigest: C.digest({ functions: deployed.functions, rules: deployed.rules, indexes: deployed.indexes, ttl: deployed.ttl,
        unavailable: deployed.unavailable ?? [] }) };
    const blockers = proofChecks(intent, observed, inputs, deployed), planDigest = C.digest(payload);
    return { ...payload, generatedAt: now(), planDigest, ready: blockers.length === 0, blockers,
      approvalTemplate: { schemaVersion: 1, approved: false, approvalId: require('node:crypto').randomUUID(),
        projectId: actor.projectId, projectNumber: actor.projectNumber, principalHash: actor.principalHash,
        operation: intent.operation, planDigest, sourceDigest: payload.sourceDigest, approvedAt: null, expiresAt: null,
        decision: { threadId: ROOT_THREAD, messageId: null } } };
  }
  async function apply(intent, inputs, approval, confirmation) {
    if (confirmation !== intent.operation) reject('phase_confirmation_required');
    const writer = await assertWriter({ intent, delegation: inputs.delegation, sourceDigest: codeDigest() });
    const current = await plan(intent, inputs);
    if (!current.ready) reject(current.blockers[0]);
    if (approval?.schemaVersion !== 1 || approval.approved !== true || !C.UUID.test(approval.approvalId)
        || approval.projectId !== actor.projectId || approval.projectNumber !== actor.projectNumber || approval.principalHash !== actor.principalHash
        || approval.operation !== intent.operation || approval.planDigest !== current.planDigest || approval.sourceDigest !== current.sourceDigest
        || approval.decision?.threadId !== ROOT_THREAD || !C.UUID.test(approval.decision?.messageId)
        || !Number.isSafeInteger(approval.approvedAt) || !Number.isSafeInteger(approval.expiresAt)
        || approval.approvedAt > now() || approval.expiresAt <= now() || approval.expiresAt - approval.approvedAt > 30 * 60000)
      reject('approval_missing_expired_or_changed');
    const auditRef = db.doc('studioOperatorApprovals/' + approval.approvalId), lockRef = db.doc(LOCK);
    await db.runTransaction(async tx => {
      const existing = await tx.get(auditRef);
      const currentControls = await Promise.all(current.snapshot.controls.map(x => tx.get(db.doc(x.path))));
      const targets = await Promise.all(current.snapshot.targets.map(t => {
        const actual = inputs.targets?.bindings?.find(b => C.hash(b.uid) === t.accountHash);
        return actual ? tx.get(db.doc(`users/${actual.uid}/profiles/account/djAccess/server`)) : Promise.resolve(null);
      }));
      if (existing.exists) reject('approval_already_used');
      if (currentControls.some((x, i) => version(x) !== current.snapshot.controls[i].version)
          || targets.some((x, i) => x && version(x) !== current.snapshot.targets[i].version)) reject('operator_snapshot_changed');
      const record = { operation: intent.operation, migrationId: intent.migrationId, projectId: actor.projectId,
        principalHash: actor.principalHash, planDigest: current.planDigest, sourceDigest: current.sourceDigest,
        decision: { threadId: approval.decision.threadId, messageId: approval.decision.messageId }, state: 'running', startedAt: now(), approvalId: approval.approvalId,
        writerAuthorization: writer?.authorization ?? 'central_owner', delegationDigest: writer?.delegationDigest ?? null,
        jobApprovalDigest: inputs.jobApproval ? C.digest(inputs.jobApproval) : null,
        intentDigest: C.digest({ ...intent, resumeOf: null }) };
      tx.create(auditRef, record); tx.set(lockRef, record);
    });
    try {
      let result;
      if (intent.operation === 'prepare') {
        await db.doc('studioMigrationBridge/current').set({ migrationId: intent.migrationId, sourceNamespace: intent.sourceNamespace, phase: 'importing' });
        result = { prepared: true };
      } else if (intent.operation === 'backup') {
        result = await require('./studio-operator-backup.cjs').backupOriginals(db, inputs.backupDestination,
          { projectId: actor.projectId, projectNumber: actor.projectNumber, migrationId: intent.migrationId, approvalId: approval.approvalId });
        const pending = await fingerprint(db.collection('pendingWishes')), canonical = await fingerprint(db.collection('liveStudioWishes'));
        if (C.digest(pending) !== C.digest(current.snapshot.pending) || C.digest(canonical) !== C.digest(current.snapshot.canonical)) reject('original_backup_stale');
        await db.doc('studioOperatorBackups/' + C.hash(intent.migrationId)).set({ ...result, pending, canonical, createdAt: now(), approvalId: approval.approvalId });
      } else if (intent.operation === 'reviewTargets') result = await migration.reviewTargets(intent.migrationId, inputs.targets.bindings);
      else result = await migration[intent.operation](intent.migrationId);
      if (['freeze', 'activate'].includes(intent.operation)) await db.doc('studioMigrationBridge/current').set({ migrationId: intent.migrationId,
        sourceNamespace: intent.sourceNamespace, phase: intent.operation === 'freeze' ? 'frozen' : 'active' }, { merge: true });
      await db.runTransaction(async tx => {
        const lock = (await tx.get(lockRef)).data();
        if (lock?.approvalId !== approval.approvalId) reject('operator_lock_changed');
        tx.set(auditRef, { state: 'complete', completedAt: now(), resultDigest: C.digest(result) }, { merge: true }); tx.delete(lockRef);
      });
      return { operation: intent.operation, completed: true, approvalId: approval.approvalId, resultDigest: C.digest(result) };
    } catch (error) {
      // Kein automatisches Entsperren bei Teilabbruch. Frische Vorschau/Freigabe für dieselbe Phase nötig.
      await db.runTransaction(async tx => {
        const lock = (await tx.get(lockRef)).data();
        if (lock?.approvalId === approval.approvalId) {
          tx.set(lockRef, { state: 'failed' }, { merge: true }); tx.set(auditRef, { state: 'failed', failedAt: now() }, { merge: true });
        }
      });
      throw error;
    }
  }
  return { plan, apply, observe };
}
async function main() {
  const { parseArgs } = require('node:util');
  const { values } = parseArgs({ options: { project: { type: 'string' }, operator: { type: 'string' }, phase: { type: 'string', default: 'prepare' },
    migration: { type: 'string' }, namespace: { type: 'string' }, deployment: { type: 'string' }, manifest: { type: 'string' },
    targets: { type: 'string' }, apply: { type: 'boolean', default: false }, approval: { type: 'string' }, confirm: { type: 'string' },
    'resume-of': { type: 'string' }, metadata: { type: 'boolean', default: false }, 'backup-file': { type: 'string' }, delegation: { type: 'string' },
    'job-approval': { type: 'string' }, 'target-preview': { type: 'string' } } });
  if (values.project !== 'radio-mischwerk') reject('explicit_production_project_required');
  if (values.apply && (!values.operator || !(values.approval || values['job-approval']) || values.metadata)) reject('explicit_operator_approval_required');
  if (values['target-preview'] && (values.apply || values.metadata)) reject('preview_mode_conflict');
  const connection = await require('./studio-operator-cloud.cjs').connectProduction(values.operator);
  try {
    const inventory = () => require('./studio-operator-inventory.cjs').deploymentInventory(connection);
    if (values.metadata) { console.log(JSON.stringify(await inventory(), null, 2)); return; }
    if (values['target-preview']) {
      console.log(JSON.stringify(await require('./studio-operator-targets.cjs').writeTargetReview(connection.db, connection.actor, values.migration,
        values['target-preview']))); return;
    }
    const intent = { projectId: values.project, operation: values.phase, migrationId: values.migration,
      sourceNamespace: values.namespace, resumeOf: values['resume-of'] ?? null };
    const inputs = { deployment: readJson(values.deployment), manifest: readJson(values.manifest), targets: readJson(values.targets),
      delegation: readJson(values.delegation), jobApproval: readJson(values['job-approval']) };
    if (values['backup-file']) {
      if (values.phase === 'backup') inputs.backupDestination = path.resolve(values['backup-file']);
      else inputs.backup = await require('./studio-operator-backup.cjs').fileProof(path.resolve(values['backup-file']));
    }
    const operator = createOperator({ ...connection, inventory });
    const phaseApproval = values.apply ? values.approval ? readJson(values.approval)
      : require('./studio-operator-approval.cjs').phaseApprovalFromJob(inputs.jobApproval, await operator.plan(intent, inputs), connection.actor, inputs) : null;
    const result = values.apply ? await operator.apply(intent, inputs, phaseApproval, values.confirm) : await operator.plan(intent, inputs);
    console.log(JSON.stringify(result, null, 2));
  } finally { await connection.close(); }
}
if (require.main === module) main().catch(error => { console.error(JSON.stringify({ error: /^[a-z][a-z0-9_]{1,80}$/.test(error.code) ? error.code : 'operator_failed' })); process.exitCode = 1; });
module.exports = { createOperator, codeDigest, ROOT_THREAD, OPERATIONS };
