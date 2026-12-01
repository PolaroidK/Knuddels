"use strict";
const { createUserError } = require("./user-errors");
const { firebaseErrorMessage } = require("./firebase-errors");
function createFirebaseRequest(fetchImpl) {
  async function requestJson(
    url,
    {
      method = "POST",
      body,
      bearerToken,
      contentType = "application/json",
      headers: extraHeaders = {},
    } = {},
  ) {
    let response;
    try {
      response = await fetchImpl(url, {
        method,
        headers: {
          ...(contentType ? { "Content-Type": contentType } : {}),
          ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
          ...extraHeaders,
        },
        ...(body === undefined
          ? {}
          : { body: typeof body === "string" ? body : JSON.stringify(body) }),
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw createUserError(
        "Firebase konnte nicht erreicht werden. Prüfe deine Internetverbindung.",
      );
    }

    let payload = {};
    try {
      payload = await response.json();
    } catch {}
    if (!response.ok) {
      const code =
        payload?.error?.status ||
        payload?.error?.message ||
        payload?.error?.code;
      const error = createUserError(firebaseErrorMessage(code));
      error.status = response.status;
      error.providerCode = String(code || "").split(":")[0];
      throw error;
    }
    return payload;
  }
  return requestJson;
}
module.exports = { createFirebaseRequest };
