"use strict";

// HTTP-Endpunkte der Kontoverwaltung: zentrale Berechtigungsverwaltung, Kontoanlage
// für die Verwaltung und DJ-Auswahlliste für Live Studio. Alle Endpunkte behalten
// ihre bisherigen Namen, Optionen und Fehlerverträge.
function accountAdminHttp({ onRequest, auth, db, permissions, accountPermissions, logger }) {
  const manageAccountPermissions = onRequest(
    { region: "europe-west3", cors: false, maxInstances: 3, concurrency: 8, timeoutSeconds: 30 },
    async (request, response) => {
      response.set("Cache-Control", "no-store");
      if (request.method !== "POST") { response.set("Allow", "POST").status(405).json({ error: { code: "method_not_allowed", message: "Bitte verwende die Berechtigungsverwaltung im Programm." } }); return; }
      const token = /^Bearer\s+(.+)$/i.exec(request.get("Authorization") || "")?.[1];
      let caller;
      try { caller = token && await auth.verifyIdToken(token, true); } catch {}
      if (!caller) { response.status(401).json({ error: { code: "unauthenticated", message: "Bitte melde dich erneut an." } }); return; }
      try { response.status(200).json(await accountPermissions.handle(caller, request.body)); }
      catch (error) {
        if (!error.status) logger.error("Berechtigungsverwaltung fehlgeschlagen", { code: "internal" });
        response.status(error.status || 500).json({ error: { code: error.code && error.status ? error.code : "internal",
          message: error.status ? error.message : "Die Berechtigungen konnten gerade nicht verarbeitet werden. Bitte versuche es erneut." } });
      }
    },
  );


  // Kontoanlage und DJ-Liste: bisheriger Fehlervertrag mit Bindestrich-Codes.
  // Liefert den angemeldeten Aufrufer oder schreibt selbst die passende Ablehnung.
  async function caller(request, response) {
    response.set("Cache-Control", "no-store");
    if (request.method !== "POST") {
      response.set("Allow", "POST").status(405).json({ error: { code: "method-not-allowed" } });
      return null;
    }
    const token = /^Bearer\s+(.+)$/i.exec(request.get("Authorization") || "")?.[1];
    let verified;
    // checkRevoked: widerrufene Sitzungen und gesperrte Konten erhalten keinen Zugriff.
    try { verified = token && await auth.verifyIdToken(token, true); } catch {}
    if (!verified) {
      response.status(401).json({ error: { code: "unauthenticated" } });
      return null;
    }
    return verified;
  }

  const createMusikredaktionAccount = onRequest(
    { region: "europe-west3", cors: false, maxInstances: 3, timeoutSeconds: 30 },
    async (request, response) => {
      const account = await caller(request, response);
      if (!account) return;
      // Wie die zentrale Berechtigungsverwaltung: nur die bestätigte feste Kontoinhaberschaft.
      if (account.email_verified !== true || !(await permissions.get(account.uid)).musicManage || !await permissions.isManager(account.uid)) {
        response.status(403).json({ error: { code: "permission-denied" } });
        return;
      }

      const email = typeof request.body?.email === "string" ? request.body.email.trim().toLowerCase() : "";
      if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        response.status(400).json({ error: { code: "invalid-email" } });
        return;
      }

      let createdUser;
      try {
        // Rechte vergibt ausschließlich accountPermissions; eine Anzeigekopie für Altclients entfällt.
        createdUser = await auth.createUser({ email, emailVerified: false, disabled: false });
        response.status(201).json({ uid: createdUser.uid, email, role: "", needsPermissionAssignment: true });
      } catch (error) {
        const code = String(error?.code || "");
        if (code === "auth/email-already-exists") {
          response.status(409).json({ error: { code: "email-already-exists" } });
          return;
        }
        logger.error("Firebase-Konto konnte nicht angelegt werden.", { code });
        response.status(500).json({ error: { code: "internal" } });
      }
    },
  );

  async function djAccount(document, callerUid) {
    const uid = document.ref.path.split("/")[1];
    if (!uid || uid === callerUid) return null;
    const moderatorId = document.get("moderatorId");
    const username = document.get("username");
    if (typeof moderatorId !== "string" || !/^[0-9]{1,15}$/.test(moderatorId)
        || typeof username !== "string" || !username.trim() || username.length > 128) return null;
    try {
      const account = await auth.getUser(uid);
      if (account.disabled || !(await permissions.get(uid)).djBroadcast) return null;
      const protocol = (await db.doc("studioProtocol/current").get()).data();
      if (protocol?.authority === "studio") {
        const link = (await db.doc("djKnuddelsLinks/" + uid).get()).data();
        if (typeof link?.nick !== "string" || !link.nick.trim()) return null;
        return { uid, username: link.nick, knuddelsNick: link.nick };
      }
      return { uid, username: username.trim() };
    } catch {
      return null;
    }
  }

  const listDjAccounts = onRequest(
    { region: "europe-west3", cors: false, maxInstances: 5, timeoutSeconds: 30 },
    async (request, response) => {
      const account = await caller(request, response);
      if (!account) return;
      const callerAccess = await db.doc(`users/${account.uid}/profiles/account/djAccess/server`).get();
      if (!callerAccess.exists || !(await permissions.get(account.uid)).djBroadcast) {
        response.status(403).json({ error: { code: "dj-access-required" } });
        return;
      }
      try {
        const accessDocuments = await db.collectionGroup("djAccess").get();
        const accounts = await Promise.all(accessDocuments.docs
          .filter(document => document.id === "server"
            && /^users\/[^/]+\/profiles\/account\/djAccess\/server$/.test(document.ref.path))
          .map(document => djAccount(document, account.uid)));
        response.status(200).json({ accounts: accounts.filter(Boolean) });
      } catch (error) {
        logger.error("DJ-Auswahlliste konnte nicht geladen werden.", { code: String(error?.code || "") });
        response.status(500).json({ error: { code: "internal" } });
      }
    },
  );

  return { manageAccountPermissions, createMusikredaktionAccount, listDjAccounts };
}

module.exports = { accountAdminHttp };
