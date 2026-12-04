"use strict";
const { createUserError } = require("./user-errors");
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const explanations = {
  session_conflict: "Die öffentliche Sendung kann derzeit nicht reserviert werden. Prüfe den Sendungsstand oder versuche es später erneut.",
  session_expired: "Die Sendefreigabe ist abgelaufen. Reserviere die Sendung ausdrücklich erneut.",
  revision_conflict: "Der Sendungsstand wurde inzwischen geändert. Prüfe den aktuellen Stand.",
  target_binding_changed: "Der zentrale Sendezugang wurde geändert. Bitte verbinde mit dem aktuellen Zugang erneut.",
  target_not_approved: "Dieses Sendeziel ist nicht für die öffentliche MischWerk-Sendung freigegeben.",
  evidence_stale: "Der Audiofortschritt konnte nicht frisch bestätigt werden.",
  generation_mismatch: "Diese Rückmeldung gehört nicht zur aktuellen Sendefreigabe.",
  nick_required: "Für dein Konto fehlt eine gültige Knuddels-Nickzuordnung.",
  permission_denied: "Dein Konto ist für diese Sendeaktion nicht freigegeben.",
  handover_conflict: "Die DJ-Übergabe wurde inzwischen geändert.",
  migration_frozen: "Die Wunschliste wird gerade umgestellt. Bitte versuche es später erneut.",
  stale_wish: "Der Wunsch wurde inzwischen geändert. Prüfe den aktuellen Stand.",
  action_retired: "Diese frühere Wunschaktion wird nicht mehr neu ausgeführt. Ein offener Auftrag bleibt anhand seines historischen Belegs klärbar.",
  prepare_first: "Bereite zuerst den ersten Wunsch vor, bevor du ihn als laufend bestätigst.",
};

function createFirebaseStudioClient({ projectId, requestJson, getIdToken, getSessionIdentity }) {
  let queueCache = null, queueGeneration = 0;
  function unavailable(endpoint, original) {
    const message = endpoint === "studioBroadcastAction"
      ? "Die öffentliche Sendungssteuerung ist noch nicht verfügbar. Deine Sendevorbereitung bleibt gespeichert."
      : "Die neue Wunschsteuerung ist noch nicht verfügbar. Offene Wunschaufträge bleiben gespeichert.";
    return Object.assign(createUserError(message), { backendUnavailable: true,
      ...(original ? { status: original.status, providerCode: original.providerCode } : {}) });
  }
  async function request(endpoint, input) {
    const token = await getIdToken(), identity = getSessionIdentity();
    let result;
    try {
      result = await requestJson(`https://europe-west3-${encodeURIComponent(projectId)}.cloudfunctions.net/${endpoint}`, {
        bearerToken: token, body: { ...input, contractVersion: 2 },
      });
    } catch (error) {
      if (error.status === 404 && (!error.providerCode || ["NOT_FOUND", "not-found"].includes(error.providerCode))
          || error.providerCode === "unsupported_version"
          || ["status", "queuePage"].includes(input.operation) && error.status === 400 && error.providerCode === "invalid_request")
        throw unavailable(endpoint, error);
      if (explanations[error.providerCode]) error.message = explanations[error.providerCode];
      throw error;
    }
    if (getSessionIdentity() !== identity) throw createUserError("Die Anmeldung hat sich geändert.");
    if (result?.contractVersion !== 2) throw unavailable(endpoint);
    if (!Number.isSafeInteger(result.serverTime))
      throw createUserError("Die Firebase-Bestätigung ist unvollständig. Der Ausgang wird erneut geprüft.");
    return result;
  }

  async function studioBroadcastRequest(input) {
    const result = await request("studioBroadcastAction", input);
    if (input.operation === "status") {
      const ids = input.requestIds || [];
      if (!Array.isArray(result.commands) || result.commands.some(command => !ids.includes(command?.requestId)
          || command.result?.requestId !== command.requestId || command.result?.applied !== true)
          || new Set(result.commands.map(command => command.requestId)).size !== result.commands.length)
        throw createUserError("Die Sendungsbelege sind unvollständig.");
    } else if (result.requestId !== input.requestId || result.applied !== true || !result.broadcast
        || input.operation === "handoverTransfer" && result.introAllowed !== true)
      throw createUserError("Die Sendungsbestätigung passt nicht zum Auftrag.");
    return result;
  }

  async function studioWishRequestV2(input) {
    const result = await request("studioWishAction", input);
    // Altdaten: defer, playing und discard erscheinen nur noch in historischen Belegen.
    // submit liefert laut Vertrag stets eine fertige Projektion. status darf einen bestätigten
    // Beleg melden, dessen Hörerprojektion noch nachläuft (projectionReady:false); dann wird gewartet.
    const receipt = (value, projectionRequired) => value && UUID.test(value.requestId) && typeof value.submissionId === "string"
      && ["accept", "prepare", "defer", "playing", "done", "discard"].includes(value.action)
      && ["pending", "applied", "rejected", "expired"].includes(value.state)
      && (value.state !== "applied"
        || value.projectionReady === true && typeof value.wishActive === "boolean"
        || !projectionRequired && value.projectionReady === false
          && (value.wishActive === null || typeof value.wishActive === "boolean"));
    if (input.operation === "submit" && (!receipt(result, true) || result.requestId !== input.requestId
        || result.submissionId !== input.submissionId || result.action !== input.action))
      throw createUserError("Die Wunschbestätigung passt nicht zum übermittelten Auftrag.");
    if (input.operation === "status" && (typeof result.available !== "boolean" || !Array.isArray(result.commands)
        || result.commands.some(item => !receipt(item, false) || !(input.requestIds || []).includes(item.requestId))
        || new Set(result.commands.map(item => item.requestId)).size !== result.commands.length))
      throw createUserError("Die Wunschbestätigung ist unvollständig. Der Auftrag bleibt zur Prüfung vorgemerkt.");
    return result;
  }

  async function loadWishQueueV2() {
    const identity = getSessionIdentity(), generation = queueGeneration;
    // Ein Konflikt verwirft immer den vollständigen Teilstand, niemals einzelne Seiten übernehmen.
    for (let attempt = 0; attempt < 3; attempt++) {
      const items = [], cursors = new Set();
      let cursor = null, revision, token;
      try {
        do {
          const known = cursor === null && queueCache?.identity === identity ? queueCache.token : null;
          const page = await studioWishRequestV2({ operation: "queuePage", cursor, ...(known ? {knownQueueToken:known} : {}) });
          if (generation !== queueGeneration || identity !== getSessionIdentity()) throw createUserError("Die Wunschfreigabe hat sich geändert.");
          if (!/^[a-f0-9]{64}$/.test(page.queueToken || "") || typeof page.unchanged !== "boolean"
              || token !== undefined && page.queueToken !== token) throw createUserError("Die Wunschrevision ist nicht vollständig bestätigt.");
          if (page.unchanged) {
            if (cursor !== null || !known || page.queueToken !== known || page.queueRevision !== queueCache?.revision
                || !Array.isArray(page.items) || page.items.length || page.nextCursor !== null || page.complete !== true)
              throw createUserError("Der unveränderte Wunschstand passt nicht zum gespeicherten Bestand.");
            return queueCache.items;
          }
          token = page.queueToken;
          if (!Number.isSafeInteger(page.queueRevision) || !Array.isArray(page.items) || page.items.length > 50
              || typeof page.complete !== "boolean" || !(page.nextCursor === null || typeof page.nextCursor === "string")
              || (revision !== undefined && page.queueRevision !== revision)
              || page.complete !== (page.nextCursor === null)) throw createUserError("Die Wunschseite ist unvollständig.");
          revision = page.queueRevision;
          for (const item of page.items) {
            if (!item || typeof item.submissionId !== "string" || !(item.text === null || typeof item.text === "string" && item.text.length <= 300)
                || !["queued", "received", "preparing", "playing"].includes(item.state)
                || !Number.isSafeInteger(item.wishRevision) || !Number.isSafeInteger(item.arrivalSequence)
                || !Number.isSafeInteger(item.position) || item.position < 1
                || !(item.origin === null || ["web", "android", "knuddels"].includes(item.origin))
                || !(item.displayName === null || typeof item.displayName === "string" && item.displayName.length <= 50))
              throw createUserError("Die Wunschliste enthält ungültige Einträge.");
            items.push({ ...item, text: item.text ?? "", sourceUpdatedAt: item.sourceUpdatedAt || item.wishRevision });
          }
          cursor = page.nextCursor;
          if (cursor !== null && cursors.has(cursor)) throw createUserError("Der Wunschabruf hat eine wiederholte Seite geliefert.");
          cursors.add(cursor);
        } while (cursor !== null);
        if (new Set(items.map(item => item.submissionId)).size !== items.length
            || items.some((item, i) => item.position !== i + 1 || i > 0 && item.arrivalSequence <= items[i-1].arrivalSequence))
          throw createUserError("Die Wunschreihenfolge ist nicht vollständig bestätigt.");
        queueCache = { identity, revision, token, items };
        return items;
      } catch (error) {
        if (error.providerCode !== "revision_conflict" || attempt === 2) { queueCache = null; throw error; }
      }
    }
  }
  return { studioBroadcastRequest, studioWishRequestV2, loadWishQueueV2,
    clearWishQueueV2Cache() { queueCache = null; queueGeneration++; } };
}

module.exports = { createFirebaseStudioClient, UUID };
