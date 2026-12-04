const { createHash, randomUUID } = require("node:crypto");
const { richText, richPlain, fromPlain } = require('./content-contract');
const { bumpTeam } = require('./page-content');
const sharp = require("sharp");

const ID = /^[a-zA-Z0-9_-]{1,80}$/;
const PHOTO_PATH = /^team-profiles\/[a-zA-Z0-9_-]{1,80}\/[a-f0-9-]{36}\.webp$/;
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

function downloadPhotoURL(file, token) {
  const host = process.env.FIREBASE_STORAGE_EMULATOR_HOST;
  const local = process.env.FUNCTIONS_EMULATOR === "true" && process.env.GCLOUD_PROJECT === "demo-radio-mischwerk-team" &&
    /^127\.0\.0\.1:\d+$/.test(host || "");
  const endpoint = local ? "http://" + host : "https://firebasestorage.googleapis.com";
  return `${endpoint}/v0/b/${file.bucket.name}/o/${encodeURIComponent(file.name)}?alt=media&token=${token}`;
}

function createProfileEditor({ db, Timestamp, HttpsError, bucket, downloadURL, warn, identity }) {
  function invalid(message = "Bitte prüfe die Profilangaben.") { throw new HttpsError("invalid-argument", message); }
  function text(value, max, required = false, multiline = false) {
    if (typeof value !== "string" || value.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value) ||
        (!multiline && /[\r\n\t]/.test(value))) invalid();
    const result = value.trim();
    if (required && !result) invalid();
    return result;
  }
  function command(data) {
    if (!data || typeof data !== "object" || Array.isArray(data) || typeof data.commandId !== "string" ||
        !ID.test(data.commandId) || data.commandId.length < 16 ||
        !Number.isSafeInteger(data.expectedRevision) || data.expectedRevision < 0 ||
        !["saveProfile", "removeProfile"].includes(data.operation)) invalid();
    const allowed = data.operation === "saveProfile" ? ["commandId", "operation", "expectedRevision", "profile"]
      : ["commandId", "operation", "expectedRevision", "profileId"];
    if (Object.keys(data).some(key => !allowed.includes(key))) invalid();
    if (data.operation === "removeProfile") {
      if (typeof data.profileId !== "string" || !ID.test(data.profileId)) invalid();
      return { commandId: data.commandId, operation: data.operation, expectedRevision: data.expectedRevision, profileId: data.profileId };
    }
    const p = data.profile;
    if (!p || typeof p !== "object" || Array.isArray(p) ||
        Object.keys(p).some(key => !["id", "nick", "functions", "gender", "about", "music", "photo", "aboutContent", "musicContent"].includes(key)) ||
        typeof p.id !== "string" || !ID.test(p.id) || !Array.isArray(p.functions) || p.functions.length > 8 ||
        !["female", "male", "unspecified"].includes(p.gender)) invalid();
    const functions = p.functions.map(value => text(value, 40, true));
    if (new Set(functions.map(value => value.toLocaleLowerCase("de"))).size !== functions.length) invalid();
    if (typeof p.photo !== "string" || p.photo.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 32) invalid();
    const formatted = {};
    for (const [field, max] of [['about',1200],['music',300]]) if (p[field+'Content'] !== undefined) {
      try { formatted[field+'Content'] = richText(p[field+'Content'], max); }
      catch (error) { invalid(error.message); }
    }
    return { commandId: data.commandId, operation: data.operation, expectedRevision: data.expectedRevision,
      profileId: p.id, profile: { id: p.id, nick: text(p.nick, 50, true), functions, gender: p.gender,
        about: formatted.aboutContent ? richPlain(formatted.aboutContent) : text(p.about, 1200, false, true),
        music: formatted.musicContent ? richPlain(formatted.musicContent) : text(p.music, 300, false, true), photo: p.photo, ...formatted } };
  }
  function receipt(saved) {
    return { commandId: saved.commandId, state: "applied", profileId: saved.profileId, resultRevision: saved.resultRevision };
  }
  function matching(saved, owner, uid, digest) {
    if (saved.kind !== "profile" || owner?.uid !== uid || saved.digest !== digest) {
      throw new HttpsError("already-exists", "Diese Auftragskennung ist bereits vergeben.");
    }
    return { ...receipt(saved), photoPath: saved.photoPath || "", oldPhotoPath: saved.oldPhotoPath || "" };
  }
  async function removeAsset(path) {
    if (!PHOTO_PATH.test(path || "")) return;
    try { await bucket().file(path).delete({ ignoreNotFound: true }); }
    catch { warn("Ein altes Teamfoto konnte nicht entfernt werden."); }
  }
  async function imageFile(photo, profileId) {
    const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(photo);
    if (!match) invalid("Bitte wähle ein PNG-, JPG- oder WebP-Bild mit höchstens 20 MB.");
    const input = Buffer.from(match[2], "base64");
    if (!input.length || input.length > MAX_IMAGE_BYTES || input.toString("base64") !== match[2]) invalid();
    let output;
    try {
      const image = sharp(input, { limitInputPixels: 16_000_000, failOn: "warning" });
      const meta = await image.metadata();
      if (meta.format !== match[1] || (meta.pages || 1) !== 1) invalid();
      output = await image.rotate().resize({ width: 1200, height: 1200, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 85 }).toBuffer();
    } catch { invalid("Das Bild ist beschädigt, animiert oder größer als 16 Megapixel."); }
    if (output.length > MAX_IMAGE_BYTES) invalid("Bitte verwende ein kleineres Bild.");
    const file = bucket().file(`team-profiles/${profileId}/${randomUUID()}.webp`);
    const token = randomUUID();
    try {
      await file.save(output, { resumable: false, validation: "crc32c", metadata: {
        contentType: "image/webp", cacheControl: "public, max-age=3600", contentDisposition: "inline",
        metadata: { firebaseStorageDownloadTokens: token },
      } });
      return { photo: await downloadURL(file, token), photoPath: file.name };
    } catch (error) {
      warn({ event: "team-photo-storage-failed", code: typeof error.code === "string" || typeof error.code === "number" ? error.code : "unknown" });
      await removeAsset(file.name);
      throw new HttpsError("unavailable", "Das Bild konnte nicht gespeichert werden. Bitte versuche es erneut.");
    }
  }

  async function submitProfileChange(data, actor) {
    const c = command(data);
    if (actor.ownOnly && (c.operation !== 'saveProfile' || c.profileId !== actor.profileId))
      throw new HttpsError('permission-denied', 'Du darfst nur dein eigenes Teamprofil bearbeiten.');
    const digest = createHash("sha256").update(JSON.stringify(c)).digest("hex");
    const changeRef = db.doc(`moderatorChanges/${c.commandId}`);
    const ownerRef = db.doc(`moderatorCommandOwners/${c.commandId}`);
    const commandRef = db.doc(`moderatorCommands/${c.commandId}`);
    const teamRef = db.doc("editorialTeam/current");
    const [previous, owner] = await Promise.all([changeRef.get(), ownerRef.get()]);
    if (previous.exists) {
      matching(previous.data(), owner.data(), actor.uid, digest);
      await removeAsset(previous.data().oldPhotoPath);
      return receipt(previous.data());
    }
    let uploaded;
    if (c.profile?.photo.startsWith("data:")) uploaded = await imageFile(c.profile.photo, c.profileId);
    let outcome;
    try {
      outcome = await db.runTransaction(async tx => {
        if (actor.ownOnly) {
          const currentIdentity = await identity.read(actor.uid, tx, 'teamOwnEdit');
          if (currentIdentity.profileId !== c.profileId)
            throw new HttpsError('permission-denied', 'Die Profilzuordnung hat sich geändert.');
        }
        const [oldChange, oldOwner, oldCommand, snapshot, signal] = await Promise.all([
          tx.get(changeRef), tx.get(ownerRef), tx.get(commandRef), tx.get(teamRef), tx.get(db.doc('publicContent/revisions')),
        ]);
        if (oldChange.exists) return { ...matching(oldChange.data(), oldOwner.data(), actor.uid, digest), duplicate: true,
          oldPhotoPath: oldChange.data().oldPhotoPath };
        if (oldCommand.exists || oldOwner.exists) throw new HttpsError("already-exists", "Diese Auftragskennung ist bereits vergeben.");
        const current = snapshot.exists ? snapshot.data() : {};
        const revision = snapshot.exists ? current.profileRevision : 0;
        if (!Number.isSafeInteger(revision) || !Number.isSafeInteger(snapshot.exists ? current.contentRevision : 0))
          throw new HttpsError('failed-precondition', 'Der gespeicherte Teamstand ist unvollständig. Es wurde nichts geändert.');
        if (revision !== c.expectedRevision) {
          throw new HttpsError("aborted", "Das Team wurde inzwischen geändert. Bitte lade das Profil mit „Änderungen verwerfen“ neu.");
        }
        // Teamprofile stehen ausschließlich in profiles; ohne Feld beginnt die Liste leer.
        const profiles = Array.isArray(current.profiles) ? [...current.profiles] : [];
        const index = profiles.findIndex(p => p.id === c.profileId);
        const old = profiles[index];
        if (actor.ownOnly && !old) throw new HttpsError('not-found', 'Dein Teamprofil ist nicht mehr vorhanden.');
        if (c.operation === "removeProfile") {
          if (!old) throw new HttpsError("not-found", "Dieses Mitglied wurde bereits entfernt.");
          profiles.splice(index, 1);
        } else {
          if (index < 0 && profiles.length >= 50) throw new HttpsError("resource-exhausted", "Es sind höchstens 50 Teammitglieder möglich.");
          if (profiles.some(p => p.id !== c.profileId && p.nick.toLocaleLowerCase("de") === c.profile.nick.toLocaleLowerCase("de"))) {
            throw new HttpsError("already-exists", "Bitte verwende für jedes Mitglied einen eigenen Namen.");
          }
          let asset = uploaded || { photo: "", photoPath: "" };
          if (!uploaded && c.profile.photo) {
            // Nur das unveränderte eigene Bild darf übernommen werden; keine fremden URLs abrufen.
            if (!old || c.profile.photo !== old.photo || !PHOTO_PATH.test(old.photoPath || "")) invalid();
            asset = { photo: old.photo, photoPath: old.photoPath };
          }
          const profile = { ...c.profile, ...asset };
          for (const [field, max] of [['about',1200],['music',300]]) {
            const key = field+'Content';
            // Reine Textanfragen behalten unveränderte Formatierung, sonst entsteht der strukturierte Text aus dem Klartext.
            if (!profile[key]) profile[key] = old?.[key] && profile[field] === old[field].trim() ? richText(old[key],max) : richText(fromPlain(profile[field]),max);
            profile[field] = richPlain(profile[key]);
          }
          if (index < 0) profiles.push(profile); else profiles[index] = profile;
        }
        const oldPhotoPath = old?.photoPath && old.photoPath !== profiles.find(p => p.id === c.profileId)?.photoPath ? old.photoPath : "";
        const now = Timestamp.now();
        const saved = { kind: "profile", commandId: c.commandId, digest, profileId: c.profileId,
          state: "applied", resultRevision: revision + 1, oldPhotoPath,
          photoPath: profiles.find(p => p.id === c.profileId)?.photoPath || "", createdAt: now, updatedAt: now };
        const contentRevision = bumpTeam(tx, db, signal, snapshot.exists ? current.contentRevision : 0);
        tx.set(teamRef, { ...(snapshot.exists ? {} : { source: "firebase", revision: 0, moderators: [] }),
          profiles, profileRevision: revision + 1, contentRevision, profilesUpdatedAt: now }, { merge: true });
        tx.create(changeRef, saved);
        tx.create(ownerRef, { uid: actor.uid, createdAt: now });
        return { ...receipt(saved), oldPhotoPath, photoPath: saved.photoPath };
      });
    } catch (error) {
      // Bei unklarer Transaktionsantwort niemals ein möglicherweise referenziertes Bild löschen.
      let confirmedAbsent = false;
      try {
        const [saved, savedOwner] = await Promise.all([changeRef.get(), ownerRef.get()]);
        if (saved.exists) outcome = matching(saved.data(), savedOwner.data(), actor.uid, digest);
        confirmedAbsent = !saved.exists;
      } catch { /* Bei einem Verbindungsausfall bleibt die Datei zur sicheren Nachprüfung erhalten. */ }
      if (!outcome) {
        if (confirmedAbsent && uploaded) await removeAsset(uploaded.photoPath);
        throw error;
      }
    }
    if (uploaded && uploaded.photoPath !== outcome.photoPath) await removeAsset(uploaded.photoPath);
    await removeAsset(outcome.oldPhotoPath);
    return { commandId: c.commandId, state: "applied", profileId: c.profileId, resultRevision: outcome.resultRevision };
  }
  submitProfileChange.normalize = command;
  submitProfileChange.preparePhoto = imageFile;
  submitProfileChange.removeAsset = removeAsset;
  return submitProfileChange;
}

module.exports = { createProfileEditor, downloadPhotoURL };
