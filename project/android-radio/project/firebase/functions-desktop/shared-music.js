"use strict";
const { createPermissions } = require("./permissions.generated");
const { exact, fail, validateEntry, validateAudioState, storedEntry, changes, versionMatches, parseMetadata, tagState } = require("./shared-music-contract");
const { HASH_ALGORITHM, validateRamp } = require("./shared-ramp");
const { isDeepStrictEqual } = require("node:util");
const { tagHullsHash } = require("./shared-mp3-tags");
const { tagValues, validateTags, rebindTags } = require("./shared-tags");

function createSharedMusic({ db, Timestamp, verifyDownload, resolveAudioIdentity, resolveTagIdentity }) {
  const rights = createPermissions({ db });
  async function audioIdentity(entry, record) {
    let hash = parseMetadata(entry.audioMetadata)?.AudioHash;
    if (!hash && record?.audioIdentity?.downloadSha256 === entry.downloadSha256 && record.audioIdentity.algorithm === HASH_ALGORITHM)
      hash = record.audioIdentity.sha256;
    return (hash || await resolveAudioIdentity(entry)).toLowerCase();
  }
  async function handle(caller, input) {
    if (!input || !["upsert", "remove", "setRamp", "setTags"].includes(input.operation)
      || !exact(input, ["operation", "documentId", "expectedUpdateTime", ...(input.operation === "upsert"
        ? ["entry", ...(Object.hasOwn(input, "audioState") ? ["audioState"] : []), ...(Object.hasOwn(input, "retireTags") ? ["retireTags"] : [])]
        : input.operation === "setRamp" ? ["ramp"] : input.operation === "setTags" ? ["tags"] : [])])
      || typeof input.documentId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(input.documentId)
      || input.expectedUpdateTime !== null && typeof input.expectedUpdateTime !== "string"
      || Object.hasOwn(input, "retireTags") && input.retireTags !== true)
      throw fail(400, "invalid_music", "Der Musikabgleich enthält keine gültige Änderung.");
    if (input.operation === "upsert") validateEntry(input.documentId, input.entry);
    if (input.retireTags && !parseMetadata(input.entry.audioMetadata))
      throw fail(400, "invalid_music", "Das Ablösen der kleinen Tagfassung benötigt eine vollständige gültige Taghülle.");
    if (Object.hasOwn(input, "audioState")) validateAudioState(input.audioState);
    if (input.operation === "setRamp") validateRamp(input.documentId, input.ramp);
    if (input.operation === "setTags") validateTags(input.documentId, input.tags);
    // Die schnelle Prüfung vermeidet auch Storageabrufe für nicht berechtigte Arbeitskonten.
    const own = await rights.get(caller.uid);
    if (!own.musicUse) throw fail(403, "permission_denied", "Das Arbeitskonto ist nicht aktiv.");
    if (input.operation === "upsert" && !(own.musicPublish || own.musicMetadataEdit || own.musicAudioEdit || own.libraryAuthority))
      throw fail(403, "permission_denied", "Diese Änderung bleibt lokal.");
    if (input.operation === "remove" && !(own.libraryAuthority && await rights.isManager(caller.uid)))
      throw fail(403, "permission_denied", "Gemeinsame Entfernungen bleiben beim Inhaberkonto.");
    if ((["setRamp", "setTags"].includes(input.operation) || input.retireTags) && !own.musicMetadataEdit)
      throw fail(403, "permission_denied", "Diese Änderung bleibt lokal.");
    const ref = db.doc("musikredaktion_catalog/" + input.documentId);
    return db.runTransaction(async transaction => {
      const access = await rights.get(caller.uid, transaction);
      const manager = await rights.isManager(caller.uid, transaction);
      const snapshot = await transaction.get(ref), old = snapshot.exists ? snapshot.data() : null;
      const requestedAudioState = input.audioState && { audioHashAlgorithm: HASH_ALGORITHM, ...input.audioState, downloadSha256: input.entry.downloadSha256 };
      if (!access.musicUse) throw fail(403, "permission_denied", "Das Arbeitskonto ist nicht aktiv.");
      const owner = access.libraryAuthority && manager;
      if (input.operation === "remove") {
        if (!owner) throw fail(403, "permission_denied", "Gemeinsame Entfernungen bleiben beim Inhaberkonto.");
        if (!old) throw fail(409, "music_changed", "Der gemeinsame Titel ist nicht mehr vorhanden.");
        if (old.removed === true) return { saved: true, unchanged: true, documentId: input.documentId };
      } else if (input.operation === "setRamp") {
        if (!access.musicMetadataEdit) throw fail(403, "permission_denied", "Diese Änderung bleibt lokal.");
        if (!old || old.removed === true) throw fail(409, "music_removed", "Der gemeinsame Titel ist nicht verfügbar.");
        if (isDeepStrictEqual(old.ramp, input.ramp)) return { saved: true, unchanged: true, documentId: input.documentId };
        if (input.ramp.revision !== (old.ramp?.revision ?? 0) + 1)
          throw fail(409, "ramp_changed", "Die gemeinsame Ramp wurde inzwischen geändert.");
        if (old.ramp?.audioSha256 === input.ramp.audioSha256 && old.ramp.state === "corrected" && input.ramp.origin !== "manual")
          throw fail(409, "ramp_manual_protected", "Die manuelle Ramp-Korrektur bleibt erhalten.");
      } else if (input.operation === "setTags") {
        if (!access.musicMetadataEdit) throw fail(403, "permission_denied", "Diese Änderung bleibt lokal.");
        if (!old || old.removed === true) throw fail(409, "music_removed", "Der gemeinsame Titel ist nicht verfügbar.");
        const values = tagValues(input.tags.values);
        if (old.tags?.audioSha256 === input.tags.audioSha256 && old.tags.revision === input.tags.revision
          && Object.keys(values).every(key => isDeepStrictEqual(old.tags.values[key], values[key])))
          return { saved: true, unchanged: true, documentId: input.documentId };
        if (input.tags.revision !== (old.tags?.revision ?? 0) + 1)
          throw fail(409, "tags_changed", "Die gemeinsamen Tagangaben wurden inzwischen geändert.");
      } else {
        if (old?.removed === true) throw fail(409, "music_removed", "Der Titel wurde gemeinsam entfernt.");
        if (old?.downloadObject && !input.entry.downloadObject)
          throw fail(400, "invalid_music", "Eine gemeinsame Entfernung benötigt den geschützten Entfernungsvorgang.");
        if (!old) {
          if (!access.musicPublish) throw fail(403, "permission_denied", "Dieser neue Titel bleibt lokal.");
        } else {
          const changed = changes(storedEntry(old), input.entry, old.audioState);
          changed.audio ||= Boolean(requestedAudioState && !isDeepStrictEqual(old.audioState, requestedAudioState));
          changed.metadata ||= Boolean(input.retireTags && old.tags);
          if (input.retireTags && !access.musicMetadataEdit)
            throw fail(403, "permission_denied", "Diese Änderung bleibt lokal.");
          if (changed.audio && !access.musicAudioEdit || changed.metadata && !access.musicMetadataEdit)
            throw fail(403, "permission_denied", "Diese Änderung bleibt lokal.");
          if (old.tags && !input.retireTags && (
            !isDeepStrictEqual(tagState(parseMetadata(old.audioMetadata ?? "")), tagState(parseMetadata(input.entry.audioMetadata)))
            || ["title", "artist"].some(key => Object.hasOwn(old.tags.values, key) && input.entry[key] !== old.tags.values[key])))
            throw fail(409, "tags_changed", "Die kleine gemeinsame Tagfassung benötigt einen gezielten Patch oder eine bestätigte vollständige Taghülle.");
          if (!changed.audio && !changed.metadata) return { saved: true, unchanged: true, documentId: input.documentId };
        }
      }
      if (old ? !versionMatches(snapshot.updateTime, input.expectedUpdateTime) : input.expectedUpdateTime !== null)
        throw fail(409, "music_changed", "Die gemeinsame Fassung wurde inzwischen geändert. Lokale Änderungen bleiben erhalten.");
      if (input.operation === "remove") {
        transaction.update(ref, { removed: true, updatedAt: Timestamp.now() });
      } else if (input.operation === "setRamp") {
        const audioHash = await audioIdentity(storedEntry(old), old);
        if (audioHash !== input.ramp.audioSha256)
          throw fail(409, "audio_changed", "Die Ramp gehört zu einer anderen Audiofassung.");
        transaction.update(ref, { ramp: input.ramp, updatedAt: Timestamp.now(),
          audioIdentity: { algorithm: HASH_ALGORITHM, sha256: audioHash.toLowerCase(), downloadSha256: old.downloadSha256 } });
      } else if (input.operation === "setTags") {
        const audioHash = await audioIdentity(storedEntry(old), old);
        if (audioHash !== input.tags.audioSha256)
          throw fail(409, "audio_changed", "Die Tagangaben gehören zu einer anderen Audiofassung.");
        const values = { ...(old.tags?.values ?? {}), ...tagValues(input.tags.values) };
        transaction.update(ref, { tags: { ...input.tags, values }, metadataAuthority: true, updatedAt: Timestamp.now(),
          ...Object.fromEntries(["title", "artist"].filter(key => Object.hasOwn(values, key)).map(key => [key, values[key]])),
          audioIdentity: { algorithm: HASH_ALGORITHM, sha256: audioHash, downloadSha256: old.downloadSha256 } });
      } else {
        // Jeder neue Audioverweis wird gegen das unveränderliche vorhandene Storageobjekt geprüft.
        if (input.entry.downloadObject && (!old || ["downloadObject", "downloadSha256", "downloadSize"].some(key => old[key] !== input.entry[key])))
          await verifyDownload(input.entry);
        if (old && !access.musicMetadataEdit && ["downloadObject", "downloadSha256", "downloadSize"].some(key => old[key] !== input.entry[key])) {
          const previousMetadata = parseMetadata(old.audioMetadata ?? '');
          const expectedTags = previousMetadata ? tagHullsHash(Buffer.from(previousMetadata.Prefix, 'base64'), Buffer.from(previousMetadata.Suffix, 'base64'))
            : await resolveTagIdentity(storedEntry(old));
          if (await resolveTagIdentity(input.entry) !== expectedTags)
            throw fail(403, 'permission_denied', 'Die private Tagänderung bleibt lokal.');
        }
        const now = Timestamp.now();
        let audioHash = parseMetadata(input.entry.audioMetadata)?.AudioHash;
        if (requestedAudioState || old?.tags && !input.retireTags) {
          if (!audioHash && old?.audioIdentity?.downloadSha256 === input.entry.downloadSha256 && old.audioIdentity.algorithm === HASH_ALGORITHM)
            audioHash = old.audioIdentity.sha256;
          if (!audioHash) audioHash = await resolveAudioIdentity(input.entry);
          if (requestedAudioState && audioHash.toLowerCase() !== requestedAudioState.audioSha256)
            throw fail(409, "audio_changed", "Der Bearbeitungsstand gehört zu einer anderen Audiospur.");
        }
        const identity = audioHash ? { algorithm: HASH_ALGORITHM, sha256: audioHash.toLowerCase(), downloadSha256: input.entry.downloadSha256 }
          : old?.downloadSha256 === input.entry.downloadSha256 ? old.audioIdentity ?? null : null;
        const previousHash = old && (parseMetadata(old.audioMetadata ?? "")?.AudioHash ?? old.audioIdentity?.sha256);
        const retainedState = old?.audioState?.downloadSha256 === old?.downloadSha256 && old?.audioState
          && (audioHash && previousHash && audioHash.toLowerCase() === previousHash.toLowerCase()
          || old.downloadSha256 === input.entry.downloadSha256) ? { ...old.audioState, downloadSha256: input.entry.downloadSha256 } : null;
        const tags = input.retireTags ? null : old?.tags ? rebindTags(old.tags, audioHash.toLowerCase()) : undefined;
        transaction.set(ref, { ...input.entry, removed: false, metadataAuthority: true,
          ...(tags === undefined ? {} : { tags }),
          addedAt: old?.addedAt ?? now, updatedAt: now, audioIdentity: identity, audioState: requestedAudioState ?? retainedState }, { merge: true });
      }
      return { saved: true, documentId: input.documentId };
    });
  }
  return { handle };
}
module.exports = { createSharedMusic };
