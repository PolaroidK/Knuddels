"use strict";

const { assertSucceeds, assertFails } = require("@firebase/rules-unit-testing");
const { doc, collection, getDoc, getDocs, setDoc, updateDoc, deleteDoc, Timestamp } = require("firebase/firestore");

module.exports = async ({ environment }) => {
  const active = ["music-owner", "music-editor", "music-requester", "music-future", "music-no-rights"];
  const inactive = ["music-disabled", "music-unassigned", "music-legacy-only"];
  const titleId = "music-rules-title";
  const hash = "a".repeat(64);
  const fields = {
    title: "Synthetischer Titel", artist: "Testgenerator", storageLocation: "musicLibrary",
    downloadObject: `musikredaktion_downloads/${titleId}/${hash}`, downloadSha256: hash,
    downloadFileName: "Titel.mp3", downloadSize: 1000, addedAt: Timestamp.now(),
    updatedAt: Timestamp.now(), removed: false,
  };
  // Die vertrauenswürdige Serverablage ist eine Testvoraussetzung, kein Client-Schreibweg.
  await environment.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, "musikredaktion_catalog", titleId), fields);
    for (const uid of [...active, ...inactive]) {
      await setDoc(doc(db, "musikredaktion_userProfiles", uid), { role: "editor", libraryOwner: uid === "music-owner" });
      if (["music-unassigned", "music-legacy-only"].includes(uid)) continue;
      await setDoc(doc(db, "accountPermissions", uid), {
        version: 1, revision: 1, enabled: uid !== "music-disabled", ownerProtected: uid === "music-owner",
        permissions: { musicPublish: uid === "music-editor", musicMetadataEdit: uid === "music-editor", musicAudioEdit: uid === "music-editor" },
      });
    }
  });
  for (const uid of active) {
    const db = environment.authenticatedContext(uid).firestore();
    await assertSucceeds(getDoc(doc(db, "musikredaktion_catalog", titleId)));
    await assertSucceeds(getDocs(collection(db, "musikredaktion_catalog")));
    // Frühere Redaktionsprofile sind nach den führenden Regeln für Clients nicht mehr lesbar und gewähren keine Rechte.
    await assertFails(getDoc(doc(db, "musikredaktion_userProfiles", uid)));
    await assertFails(updateDoc(doc(db, "musikredaktion_userProfiles", uid), { libraryOwner: true }));
  }
  const clients = [...active, ...inactive].map(uid => environment.authenticatedContext(uid).firestore());
  clients.push(environment.unauthenticatedContext().firestore());
  for (const db of clients) {
    await assertFails(setDoc(doc(db, "musikredaktion_catalog", "new-title"), fields));
    await assertFails(updateDoc(doc(db, "musikredaktion_catalog", titleId), { title: "Umbenannt", updatedAt: Timestamp.now() }));
    await assertFails(updateDoc(doc(db, "musikredaktion_catalog", titleId), { removed: true }));
    await assertFails(deleteDoc(doc(db, "musikredaktion_catalog", titleId)));
  }
  for (const uid of inactive) {
    const db = environment.authenticatedContext(uid).firestore();
    await assertFails(getDoc(doc(db, "musikredaktion_catalog", titleId)));
    await assertFails(getDocs(collection(db, "musikredaktion_catalog")));
  }
  const anonymous = environment.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(anonymous, "musikredaktion_catalog", titleId)));
  await assertFails(getDoc(doc(anonymous, "musikredaktion_userProfiles/music-owner")));
  console.log("Musikregeln: Aktive Arbeitskonten lesen den Bestand; inaktive, unzugeordnete und anonyme Clients nicht. Direkte Katalogänderungen einschließlich Owner sind gesperrt; gemeinsame Writes gehören zu syncSharedMusic.");
};
