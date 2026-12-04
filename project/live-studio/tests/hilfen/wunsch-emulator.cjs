"use strict";
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { doc, getDoc, setDoc } = require("firebase/firestore");
const { assertFails } = require("@firebase/rules-unit-testing");

// Der Radio-Backendtest prüft Projektion, Transaktionen, Wunschabruf und Wiederholungsschutz.
// Das Studio liest Wünsche ausschließlich über studioWishAction (queuePage); hier werden nur
// die Zugriffsgrenzen der internen Wunschdokumente für Studio-Konten geprüft.
module.exports = async function testWishSync({ client, owner, anonymous, environment }) {
  if (!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST || "")) throw new Error("Nur lokaler Emulator zulässig.");
  const hash = value => createHash("sha256").update(value).digest("hex");
  const activePath = `liveStudioWishes/${hash("beta")}`;
  await environment.withSecurityRulesDisabled(context => setDoc(doc(context.firestore(), activePath), {
    submissionId: "beta", position: 1, state: "queued", active: true, sourceUpdatedAt: Date.now(),
    origin: "android", displayName: "Androidhörer", text: "Zweite Band - Abendrot",
  }));
  assert.ok((await client.getSession()).uid, "Studio-Konto ist angemeldet");
  await assertFails(getDoc(doc(owner, activePath)));
  await assertFails(getDoc(doc(anonymous, activePath)));
  await assertFails(setDoc(doc(owner, activePath), { active: true }));
  const dj = environment.authenticatedContext((await client.getSession()).uid).firestore();
  await assertFails(setDoc(doc(dj, activePath), { active: true }));
  await assertFails(setDoc(doc(dj, "liveStudioWishSync/current"), { revision: hash("fremd") }));
  await assertFails(getDoc(doc(dj, `liveStudioWishEvents/${hash("private-event")}`)));
  await assertFails(getDoc(doc(dj, "liveStudioWishControl/current")));
  await assertFails(setDoc(doc(dj, `liveStudioWishCommands/${hash("private-command")}`), { state: "pending" }));
  console.log("Lokaler Studio-/Firestore-Wunschtest: getrennte Zugriffsrechte der internen Wunschdokumente bestanden. Wunschabruf und Quittierung prüft der Radio-Bereich.");
};
