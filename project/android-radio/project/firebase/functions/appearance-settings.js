"use strict";

// Gemeinsame Gestaltung (Standard oder Weihnachten) für Homepage und Android; Schreiben nur mit designManage.
function createAppearanceSettings({ db, Timestamp, HttpsError, permissions }) {
  return async function setSeasonalAppearance(request) {
    const uid = request.auth?.uid;
    if (!uid || request.auth.token?.email_verified !== true)
      throw new HttpsError("unauthenticated", "Bitte melde dich mit einem bestätigten Konto an.");
    const data = request.data;
    if (!data || typeof data !== "object" || Array.isArray(data) ||
        Object.keys(data).length !== 1 || !["standard", "christmas"].includes(data.appearance))
      throw new HttpsError("invalid-argument", "Bitte wähle eine gültige Gestaltung.");
    const ref = db.doc("appearanceSettings/current");
    await db.runTransaction(async transaction => {
      const capabilities = await permissions.get(uid, transaction);
      if (!capabilities.designManage)
        throw new HttpsError("permission-denied", "Für diese Einstellung ist dein Konto nicht freigegeben.");
      transaction.set(ref, { appearance: data.appearance, updatedAt: Timestamp.now() });
    });
    return { appearance: data.appearance };
  };
}

module.exports = { createAppearanceSettings };
