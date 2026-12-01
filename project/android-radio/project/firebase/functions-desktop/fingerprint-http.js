"use strict";
const { strictJson } = require("./shared-ramp");
const { failure } = require("./fingerprint-contract");

function fingerprintHttp({ onRequest, auth, service, secret, logger }) {
  return onRequest({ region: "europe-west3", cors: false, maxInstances: 1, concurrency: 1, timeoutSeconds: 30, secrets: [secret] }, async (request, response) => {
    response.set("Cache-Control", "no-store");
    if (request.method !== "POST") { response.set("Allow", "POST").status(405).json({ error: { code: "method_not_allowed" } }); return; }
    const token = /^Bearer\s+(.+)$/i.exec(request.get("Authorization") || "")?.[1];
    let caller;
    try { caller = token && await auth.verifyIdToken(token, true); } catch {}
    if (!caller) { response.status(401).json({ error: { code: "unauthenticated" } }); return; }
    const controller = new AbortController();
    const cancel = () => { if (!response.writableEnded) controller.abort(); };
    response.once?.("close", cancel);
    try {
      let input = request.body;
      if (request.rawBody) {
        if (request.rawBody.length > 200000) throw failure(400, "invalid_lookup");
        try { input = strictJson(request.rawBody.toString("utf8")); } catch { throw failure(400, "invalid_lookup"); }
      }
      const result = await service.handle(caller, input, controller.signal);
      if (!response.destroyed) response.status(200).json(result);
    } catch (error) {
      if (!error.status) logger.error("Aufnahme-Recherche fehlgeschlagen", { code: "internal" });
      if (response.destroyed) return;
      if (error.retryAfterMs) response.set("Retry-After", String(Math.ceil(error.retryAfterMs / 1000)));
      response.status(error.status || 500).json({ error: { code: error.status ? error.code : "internal",
        ...(error.retryAfterMs ? { retryAfterMs: error.retryAfterMs } : {}) } });
    } finally { response.removeListener?.("close", cancel); }
  });
}
module.exports = { fingerprintHttp };
