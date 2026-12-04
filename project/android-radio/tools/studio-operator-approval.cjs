'use strict';
const C = require('../firebase/functions/studio-contract');
const ROOT_THREAD = '01a1ea39-2c36-7173-a4ad-ad3c9fffb4a0';
function verifyDelegation(delegation, actor, intent, sourceDigest, now = Date.now()) {
  if (delegation?.schemaVersion !== 1 || delegation.approved !== true || delegation.environment !== actor.environment
      || delegation.projectId !== actor.projectId || delegation.projectNumber !== actor.projectNumber
      || delegation.principalHash !== actor.principalHash || delegation.migrationId !== intent.migrationId
      || delegation.sourceNamespace !== intent.sourceNamespace || delegation.sourceDigest !== sourceDigest
      || !Array.isArray(delegation.operations) || !delegation.operations.includes(intent.operation)
      || delegation.decision?.threadId !== ROOT_THREAD || !C.UUID.test(delegation.decision?.messageId)
      || !Number.isSafeInteger(delegation.approvedAt) || !Number.isSafeInteger(delegation.expiresAt)
      || delegation.approvedAt > now || delegation.expiresAt <= now || delegation.expiresAt - delegation.approvedAt > 8 * 3600000)
    throw Object.assign(new Error('operator_delegation_invalid'), { code: 'operator_delegation_invalid' });
  return { authorization: 'explicit_owner_delegation', delegationDigest: C.digest(delegation) };
}
function verifyJobApproval(job, actor, intent, sourceDigest, inputs, now = Date.now()) {
  verifyDelegation(job, actor, intent, sourceDigest, now);
  const manifestBound = job.sourceManifestDigest !== null ? job.sourceManifestDigest === (inputs.manifest ? C.digest(inputs.manifest) : null)
    : job.sourceManifestPolicy === 'verified-native-original' && (!inputs.manifest || inputs.manifest.reviewedOriginalSnapshot === true);
  if (job.purpose !== 'migration-job' || !manifestBound
      || job.targetReviewDigest !== (inputs.targets ? C.digest(inputs.targets) : null))
    throw Object.assign(new Error('migration_job_approval_changed'), { code: 'migration_job_approval_changed' });
}
function phaseApprovalFromJob(job, plan, actor, inputs, now = Date.now()) {
  verifyJobApproval(job, actor, plan.intent, plan.sourceDigest, inputs, now);
  return { ...plan.approvalTemplate, approved: true, approvedAt: now,
    expiresAt: Math.min(now + 30 * 60000, job.expiresAt), decision: job.decision, jobApprovalDigest: C.digest(job) };
}
module.exports = { ROOT_THREAD, verifyDelegation, verifyJobApproval, phaseApprovalFromJob };
