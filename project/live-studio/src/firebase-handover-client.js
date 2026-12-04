"use strict";
const { createUserError } = require("./user-errors");

// Nur die authentifizierte DJ-Auswahl. Übergaben schreibt ausschließlich studioBroadcastAction.
function createFirebaseHandoverClient({ projectId, requireConfiguration, requestJson, getIdToken, getSessionIdentity }) {
  let cache = null;
  let pending = null;
  let generation = 0;
  async function listDjAccounts({ refresh = false } = {}) {
    if (refresh) return refreshAccounts();
    const uid = getSessionIdentity()?.uid;
    if (cache && cache.uid === uid) {
      if (Date.now() - cache.at >= 60000) void refreshAccounts().catch(() => {});
      return cache.accounts;
    }
    return refreshAccounts();
  }
  function refreshAccounts() {
    if (pending) return pending;
    const token = generation;
    const uid = getSessionIdentity()?.uid;
    const operation = fetchAccounts().then(accounts => {
      if (token === generation && getSessionIdentity()?.uid === uid) cache = { uid, accounts, at: Date.now() };
      return accounts;
    }).finally(() => { if (pending === operation) pending = null; });
    pending = operation;
    return operation;
  }
  async function fetchAccounts() {
    requireConfiguration();
    const result = await requestJson(`https://europe-west3-${encodeURIComponent(projectId)}.cloudfunctions.net/listDjAccounts`, {
      method: "POST", bearerToken: await getIdToken(), body: {},
    });
    if (!Array.isArray(result.accounts)) throw createUserError("Die DJ-Auswahlliste ist ungültig.");
    const ownUid = getSessionIdentity()?.uid;
    return result.accounts.filter(account => account && typeof account.uid === "string" && account.uid !== ownUid
      && typeof account.username === "string");
  }
  return { listDjAccounts, clearDjAccountsCache() { ++generation; cache = null; pending = null; } };
}
module.exports = { createFirebaseHandoverClient };
