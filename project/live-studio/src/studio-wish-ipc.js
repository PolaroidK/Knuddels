"use strict";
const { createUserError } = require("./user-errors");
const { UUID } = require("./firebase-studio-client");

// Queuezugriff und Auftragsbelege sind getrennt: ein offener Beleg bleibt auch ohne Sendung lesbar.
function registerStudioWishIpc({ ipcMain, getClient, getControl, getStore }) {
  const inactive = client => {
    client.clearWishQueueV2Cache();
    return { available: false, wishes: [], commands: [], serverTime: null };
  };
  const unavailable = (client, error) => ({ ...inactive(client), backendUnavailable: true, message: error.message });
  ipcMain.handle("cloud:load-live-studio-wishes", async () => {
    const client = await getClient();
    if (!getControl().view().confirmed) return inactive(client);
    try {
      const items = await client.loadWishQueueV2();
      return getControl().view().confirmed ? items : inactive(client);
    } catch (error) {
      if (error.backendUnavailable) return unavailable(client, error);
      if (["session_expired", "permission_denied"].includes(error.providerCode)) return inactive(client);
      throw error;
    }
  });
  ipcMain.handle("cloud:studio-wish-status", async (_event, input = []) => {
    if (!Array.isArray(input) || input.length > 20 || input.some(id => !UUID.test(id)))
      throw createUserError("Die Wunschbelegabfrage ist ungültig.");
    const client = await getClient();
    if (!input.length && !getControl().view().confirmed) return inactive(client);
    try {
      const result = await client.studioWishRequestV2({ operation: "status", requestIds: input });
      return { ...result, available: result.available && getControl().view().confirmed };
    } catch (error) {
      if (error.backendUnavailable) return unavailable(client, error);
      throw error;
    }
  });
  ipcMain.handle("cloud:studio-wish-submit", async (_event, input) => {
    if (!["accept", "prepare", "done"].includes(input?.action))
      throw createUserError("Dieser frühere Wunschauftrag muss anhand seines historischen Belegs geklärt werden.");
    if (input?.contractVersion !== 2 || !Number.isSafeInteger(input.expectedWishRevision))
      throw createUserError("Der alte Wunschauftrag muss zuerst anhand seines migrierten Belegs geklärt werden.");
    if (!getControl().view().confirmed)
      throw createUserError("Die Wunschaktion wartet auf eine bestätigte eigene Sendung. Der offene Auftrag bleibt gespeichert.");
    const client = await getClient(), uid = client.getIdentity()?.uid;
    const store = getStore(), saved = (await store.read()).studioWishSubmission;
    const supplied = { requestId: input.requestId, submissionId: input.submissionId, action: input.action,
      expectedWishRevision: input.expectedWishRevision };
    let body;
    if (saved?.uid === uid && saved.body.requestId === input.requestId) {
      if (Object.keys(supplied).some(key => supplied[key] !== saved.body[key]))
        throw createUserError("Der gespeicherte Wunschauftrag passt nicht zur Wiederholung.");
      body = saved.body;
    } else {
      const binding = await getControl().wishBinding();
      body = { operation: "submit", ...binding, ...supplied };
      await store.save({ studioWishSubmission: { uid, body } });
    }
    try { return await client.studioWishRequestV2(body); }
    catch (error) {
      if (!error.backendUnavailable && Number.isInteger(error.status) && error.status < 500)
        return { ...supplied, state: "rejected", message: error.message };
      throw error;
    }
  });
}
module.exports = { registerStudioWishIpc };
