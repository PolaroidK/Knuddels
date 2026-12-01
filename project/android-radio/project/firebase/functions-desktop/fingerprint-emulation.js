"use strict";
// Nur ein ausdrücklich konfigurierter Loopback-Prüfdienst in einem Demo-Projekt
// ersetzt AcoustID. Fehlende Emulator-Konfiguration sendet nichts ins Internet.
function fingerprintEmulation(env = process.env) {
  if (env.FUNCTIONS_EMULATOR !== "true") return null;
  const unavailable = { getKey: () => "" };
  if (!/^demo-/.test(env.GCLOUD_PROJECT || "")
    || ![env.FIREBASE_AUTH_EMULATOR_HOST, env.FIRESTORE_EMULATOR_HOST].every(value => /^(127\.0\.0\.1|localhost):\d+$/.test(value || ""))) return unavailable;
  let url;
  try { url = new URL(env.MUSIC_FINGERPRINT_FIXTURE_URL); } catch { return unavailable; }
  if (url.protocol !== "http:" || url.hostname !== "127.0.0.1" || !url.port || url.username || url.password
    || url.pathname !== "/lookup" || url.search || url.hash) return unavailable;
  return { getKey: () => "synthetic-application-token", lookupUrl: url.href };
}
module.exports = { fingerprintEmulation };
