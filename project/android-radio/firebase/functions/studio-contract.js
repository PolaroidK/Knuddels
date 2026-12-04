'use strict';
const { createHash } = require('node:crypto');
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const OWNER = /^[a-f0-9]{64}$/;
const WISH = /^(?:[A-Za-z0-9_-]{1,80}|knuddels:[A-Za-z0-9_-]{1,84})$/;
const PROTOCOL = 'studioProtocol/current';
const BROADCAST = 'studioBroadcast/current';
const QUEUE = 'studioQueue/current';
const fail = (status, code) => { throw Object.assign(new Error(code), { status, code }); };
const hash = value => createHash('sha256').update(value).digest('hex');
function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
  return JSON.stringify(value);
}
const digest = value => hash(canonical(value));
const int = value => Number.isSafeInteger(value) && value >= 0;
const ms = value => value?.toMillis?.() ?? (typeof value === 'number' ? value : 0);
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const text = (value, max, empty = false) => typeof value === 'string' && value.length <= max && (empty || value.trim()) && !/[\u0000-\u001f\u007f]/u.test(value);
const terminal = state => ['done', 'discarded'].includes(state);
function version(input) { if (!object(input) || input.contractVersion !== 2) fail(400, 'unsupported_version'); }
function request(input) { version(input); if (!UUID.test(input.requestId)) fail(400, 'invalid_request'); }
function evidence(input, previous, generationChanged = false) {
  const e = input.evidence;
  if (!object(e) || Object.keys(e).sort().join(',') !== 'confirmationSeq,pcmFrames,progressAgeMs,sourceAudioBytes'
      || ![e.confirmationSeq, e.pcmFrames, e.sourceAudioBytes, e.progressAgeMs].every(int)
      || e.confirmationSeq < 1 || e.pcmFrames < 1 || e.sourceAudioBytes < 1 || e.progressAgeMs > 5000) fail(409, 'evidence_stale');
  if (!UUID.test(input.connectionGeneration)) fail(400, 'invalid_request');
  if (!generationChanged && previous && (e.confirmationSeq <= previous.confirmationSeq
      || e.pcmFrames <= previous.pcmFrames || e.sourceAudioBytes <= previous.sourceAudioBytes)) fail(409, 'evidence_stale');
  return e;
}
// Ohne gültiges Protokolldokument gibt es keinen öffentlichen Senderstand; es wird kein Wert erfunden.
function publicStation(session, protocol, previous, now) {
  if (!['legacy', 'studio'].includes(protocol?.authority) || !text(protocol.protocolEpoch, 128)) fail(503, 'protocol_unavailable');
  const live = session?.state === 'live' && session.validUntil > now;
  const ended = session?.state === 'ended';
  return { contractVersion: 2, authority: protocol.authority, protocolEpoch: protocol.protocolEpoch, revision: session?.revision ?? 0,
    broadcastState: live ? 'live' : ended ? 'ended' : 'unknown',
    wishboxOpen: live && session.wishboxOpen === true, onAir: live,
    moderatorNick: live ? session.nick : null, topic: live ? session.topic : null,
    validUntil: live ? session.validUntil : 0, updatedAt: live ? session.lastConfirmedAt : ended ? now : 0,
    serverTime: now, queueRevision: previous?.queueRevision ?? 0,
    ...(previous?.ticker ? { ticker: previous.ticker, tickerUpdatedAt: previous.tickerUpdatedAt ?? previous.updatedAt } : {}) };
}
const targetVersion = snapshot => snapshot.updateTime ? `${snapshot.updateTime.seconds}:${snapshot.updateTime.nanoseconds}` : '';
function targetHash(value) {
  if (!value || !text(value.host, 253) || !/^[A-Za-z0-9.-]+$/.test(value.host)
      || !int(value.port) || value.port < 1 || value.port > 65535 || typeof value.tls !== 'boolean'
      || !/^[0-9]{1,15}$/.test(value.moderatorId) || Number(value.moderatorId) < 1
      || value.mountpoint !== '/dj' + String(Number(value.moderatorId)).padStart(2, '0')) fail(403, 'target_not_approved');
  return digest({ host: value.host.trim().toLowerCase(), port: value.port, tls: value.tls,
    moderatorId: String(Number(value.moderatorId)), mountpoint: value.mountpoint });
}
module.exports = { UUID, OWNER, WISH, PROTOCOL, BROADCAST, QUEUE, fail, hash, canonical, digest, int, ms,
  object, text, terminal, version, request, evidence, publicStation, targetVersion, targetHash };
