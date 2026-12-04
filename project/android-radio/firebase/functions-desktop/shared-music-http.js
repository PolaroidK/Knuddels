"use strict";
const { strictJson } = require("./shared-ramp");

function sharedMusicHttp({ onRequest, auth, service, logger }) {
  return onRequest({ region: "europe-west3", cors: false, maxInstances: 3, concurrency: 8, timeoutSeconds: 120 }, async (request, response) => {
    response.set("Cache-Control", "no-store");
    if (request.method !== "POST") { response.set("Allow", "POST").status(405).json({ error: { code: "method_not_allowed" } }); return; }
    const token = /^Bearer\s+(.+)$/i.exec(request.get("Authorization") || "")?.[1];
    let caller;
    try { caller = token && await auth.verifyIdToken(token, true); } catch {}
    if (!caller) { response.status(401).json({ error: { code: "unauthenticated" } }); return; }
    try {
      let input = request.body;
      if (request.rawBody) {
        try { input = strictJson(request.rawBody.toString("utf8")); }
        catch (error) { if (error.status) throw error; throw Object.assign(new Error("Ungültige JSON-Anfrage."), { status: 400, code: "invalid_music" }); }
      }
      response.status(200).json(await service.handle(caller, input));
    }
    catch (error) {
      if (!error.status) logger.error("Gemeinsamer Musikabgleich fehlgeschlagen", { code: "internal" });
      response.status(error.status || 500).json({ error: { code: error.status ? error.code : "internal",
        message: error.status ? error.message : "Die gemeinsame Fassung konnte gerade nicht gespeichert werden." } });
    }
  });
}
module.exports = { sharedMusicHttp };
