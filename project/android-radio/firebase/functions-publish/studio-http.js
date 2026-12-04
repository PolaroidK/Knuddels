// HTTP-Grenze der Live-Studio-Aktionen: Anmeldung per Firebase-ID-Token und
// Verteilung auf Sendeaktionen, Wunschqueue V2 und DJ-Knuddels-Zuordnung.
// Fachliche Prüfungen liegen in den Studio-Modulen.

async function verifiedUid(auth, request) {
  const token = /^Bearer\s+(.+)$/i.exec(request.get('Authorization') || '')?.[1];
  let uid;
  try { uid = token && (await auth.verifyIdToken(token, true)).uid; } catch {}
  return uid;
}

function createStudioHttp({ auth, logger, permissions, broadcast, queue, wishLinks }) {
  async function broadcastAction(request, response) {
    response.set('Cache-Control', 'no-store');
    if (request.method !== 'POST') { response.set('Allow', 'POST').status(405).json({ contractVersion: 2, error: { code: 'method_not_allowed' } }); return; }
    const uid = await verifiedUid(auth, request);
    if (!uid) { response.status(401).json({ contractVersion: 2, error: { code: 'unauthenticated' } }); return; }
    try { response.status(200).json(await broadcast.action(uid, request.body)); }
    catch (error) { response.status(error.status || 503).json({ contractVersion: 2, error: { code: error.status ? error.code : 'unavailable' } }); }
  }

  async function wishAction(request, response) {
    response.set("Cache-Control", "no-store");
    if (request.method !== "POST") { response.set("Allow", "POST").status(405).json({ error: { code: "method_not_allowed" } }); return; }
    const uid = await verifiedUid(auth, request);
    if (!uid) { response.status(401).json({ error: { code: "unauthenticated" } }); return; }
    try {
      const input = request.body;
      if (input?.operation === "setDjKnuddelsLink") {
        if (!(await permissions.get(uid)).musicManage) {
          response.status(403).json({ error: { code: "editor_required" } }); return;
        }
        response.status(200).json(await wishLinks.save(input)); return;
      }
      if (input?.contractVersion === 2) {
        let result;
        if (input.operation === 'status') result = await queue.status(uid, input.requestIds);
        else if (input.operation === 'submit') result = await queue.action(uid, input);
        else if (input.operation === 'queuePage') result = await queue.page(uid, input);
        else { response.status(400).json({ contractVersion: 2, error: { code: 'invalid_request' } }); return; }
        response.status(200).json(result); return;
      }
      // Die frühere Wunschregie ohne Vertragsversion ist entfallen; die Antwort entspricht der bisherigen Studio-Autorität.
      response.status(409).json({ error: { code: 'unsupported_version' } });
    } catch (error) {
      if (!error.status) logger.warn("Studio-Wunschaktion fehlgeschlagen", { rejectionCode: "internal" });
      response.status(error.status || 500).json({ error: { code: error.status ? error.code : "internal" } });
    }
  }

  return { broadcastAction, wishAction };
}

module.exports = { createStudioHttp };
