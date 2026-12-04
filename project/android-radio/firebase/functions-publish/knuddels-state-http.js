// HTTP-Grenze des signierten Knuddels-Status-POST: Methode, HMAC-Authentisierung
// und Verteilung auf Studiovertrag V2 oder den bisherigen Statusweg V1.
const { authenticateRequest } = require("./request-auth");
const { unwrapKnuddelsState } = require("./knuddels-state-payload");

function createKnuddelsStateHttp({ secret, logger, relayV2, stateV1 }) {
  return async function publishKnuddelsState(request, response) {
    response.set("Cache-Control", "no-store");
    if (request.method !== "POST") {
      response.set("allow", "POST").status(405).json({ error: "method_not_allowed" });
      return;
    }
    const auth = authenticateRequest(request, secret(), Date.now());
    if (!auth.authenticated) {
      logger.warn("Rejected Knuddels status request: authentication failed", auth.diagnostics);
      response.status(401).json({ error: "unauthorized" });
      return;
    }

    // Erst nach erfolgreicher Authentisierung die fachliche Nutzlast prüfen.
    const payload = unwrapKnuddelsState(auth.body);
    if (payload?.contractVersion === 2) {
      try { response.status(200).json(await relayV2.handle(payload)); }
      catch (error) { response.status(error.status || 503).json({ contractVersion: 2, error: { code: error.status ? error.code : 'unavailable' } }); }
      return;
    }
    const { status, body } = await stateV1.handle(payload);
    response.status(status).json(body);
  };
}

module.exports = { createKnuddelsStateHttp };
