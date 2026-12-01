"use strict";
const { randomUUID } = require("node:crypto");
const { failure } = require("./fingerprint-contract");
const SPACING_MS = 400, LEASE_MS = 15000;

function createFingerprintLease({ db, Timestamp, permissions, now = Date.now }) {
  const ref = db.doc("musicResearchLimits/acoustidLookup");
  async function acquire(uid) {
    const leaseId = randomUUID();
    return db.runTransaction(async transaction => {
      if (!(await permissions.get(uid, transaction)).musicUse) throw failure(403, "permission_denied");
      const snapshot = await transaction.get(ref), previous = snapshot.data();
      if (previous && previous.version !== 1) throw failure(503, "lookup_unavailable");
      const time = now(), allowed = Math.max(previous?.leaseUntil?.toMillis() || 0, previous?.nextAllowedAt?.toMillis() || 0);
      if (allowed > time) throw failure(429, "lookup_busy", Math.min(60000, Math.max(SPACING_MS, allowed - time)));
      transaction.set(ref, { version: 1, leaseId, leaseUntil: Timestamp.fromMillis(time + LEASE_MS), nextAllowedAt: Timestamp.fromMillis(time) });
      return leaseId;
    });
  }
  async function release(leaseId, cooldown = SPACING_MS) {
    return db.runTransaction(async transaction => {
      const previous = (await transaction.get(ref)).data();
      if (previous?.leaseId !== leaseId) return;
      transaction.set(ref, { version: 1, leaseId: null, leaseUntil: Timestamp.fromMillis(0),
        nextAllowedAt: Timestamp.fromMillis(now() + Math.max(SPACING_MS, Math.min(60000, cooldown))) });
    });
  }
  return { acquire, release };
}
module.exports = { createFingerprintLease, SPACING_MS, LEASE_MS };
