"use strict";
const { randomUUID } = require("node:crypto");
const { CATALOG, ASSIGNABLE_KEYS, PAGE_KEYS, KEYS, configuredFlags, validUid, createPermissions } = require("./permissions.generated");
const { readStudioBinding, invalidateStudioBinding } = require('./studio-invalidation');
const { createEditorialBindings } = require('./editorial-bindings');
const fail = (status, code, message) => Object.assign(new Error(message), { status, code });
const exact = (value, keys) => value && typeof value === "object" && !Array.isArray(value)
  && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const pageKeys = Object.values(PAGE_KEYS);
// Rechteschema 3: alle Einzelrechte; homepageEdit ist kein eigenes Kästchen und folgt den sechs Seitenrechten.
const SCHEMA_KEYS = ASSIGNABLE_KEYS.filter(key => key !== 'homepageEdit');
const SCHEMA_CATALOG = CATALOG.filter(item => SCHEMA_KEYS.includes(item.key));
// Verwaltung, Musikredaktion und Live Studio ab 1.1 senden für Kontenliste und Speichern ausschließlich Schema 3.
function requireCurrentSchema(input) {
  if (input.schemaVersion !== 3)
    throw fail(409, "client_update_required", "Bitte aktualisiere die Verwaltung, um Berechtigungen zu bearbeiten.");
}

function createAccountPermissions({ db, auth, Timestamp }) {
  const rights = createPermissions({ db });
  const bindings = createEditorialBindings({ db, auth, Timestamp, isManager: rights.isManager });
  // Ohne schemaVersion (Live Studio) gilt derselbe aktuelle Schlüsselsatz.
  async function self(uid) {
    const own = await rights.get(uid);
    const keys = [...SCHEMA_KEYS, ...KEYS.filter(key => !ASSIGNABLE_KEYS.includes(key))];
    return { catalog: SCHEMA_CATALOG, permissions: Object.fromEntries(keys.map(key => [key, own[key]])),
      enabled: own.enabled, revision: own.revision, canManagePermissions: await rights.isManager(uid) };
  }
  async function manager(caller, transaction) {
    if (caller.email_verified !== true || !await rights.isManager(caller.uid, transaction))
      throw fail(403, "permission_denied", "Nur die Kontoinhaberin oder der Kontoinhaber darf Berechtigungen verwalten.");
  }
  async function list(caller, input) {
    requireCurrentSchema(input);
    const keys = ["operation", ...(input.pageToken === undefined ? [] : ["pageToken"]), "schemaVersion"];
    if (!exact(input, keys)
      || input.pageToken !== undefined && (typeof input.pageToken !== "string" || input.pageToken.length > 2000))
      throw fail(400, "invalid_request", "Bitte lade die Kontenliste erneut.");
    await manager(caller);
    const page = await auth.listUsers(200, input.pageToken || undefined);
    const config = (await db.doc("permissionManagement/config").get()).data();
    const accounts = await Promise.all(page.users.filter(user => user.email).map(async user => {
      const value = (await db.doc("accountPermissions/" + user.uid).get()).data();
      const alias = (await db.doc("permissionManagement/private/accountNames/" + user.uid).get()).data();
      return { uid: user.uid, email: user.email, accountDisabled: user.disabled === true,
        isOwner: config.ownerUid === user.uid, displayName: alias?.name || "", nameRevision: alias?.revision || 0,
        enabled: value?.version === 1 && value.enabled === true, revision: value?.revision || 0,
        permissions: Object.fromEntries(SCHEMA_KEYS.map(key => [key, configuredFlags(value)[key]])) };
    }));
    return { accounts, nextPageToken: page.pageToken || null };
  }
  async function save(caller, input) {
    requireCurrentSchema(input);
    const requestKeys = ["operation", "schemaVersion", "uid", "expectedRevision", "expectedNameRevision", "enabled", "displayName", "permissions"];
    if (!exact(input, requestKeys)
      || !validUid(input.uid) || !Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 0
      || !Number.isSafeInteger(input.expectedNameRevision) || input.expectedNameRevision < 0
      || typeof input.enabled !== "boolean" || typeof input.displayName !== "string"
      || input.displayName.trim().length > 80 || /[\u0000-\u001f\u007f]/u.test(input.displayName)
      || !(exact(input.permissions, SCHEMA_KEYS) && SCHEMA_KEYS.every(key => typeof input.permissions[key] === 'boolean'))) throw fail(400, "invalid_permissions", "Bitte prüfe die ausgewählten Berechtigungen und ihre Voraussetzungen.");
    await manager(caller);
    let target;
    try { target = await auth.getUser(input.uid); }
    catch { throw fail(409, "account_unavailable", "Das ausgewählte Konto ist nicht mehr verfügbar."); }
    if (!target.email || target.disabled) throw fail(409, "account_unavailable", "Das ausgewählte Konto ist gesperrt oder nicht für die Verwaltung geeignet.");
    return db.runTransaction(async transaction => {
      // Die Verwaltungsbindung und Revision werden unmittelbar im atomaren Schreibvorgang erneut geprüft.
      await manager(caller, transaction);
      const configRef = db.doc("permissionManagement/config");
      const config = (await transaction.get(configRef)).data();
      const ref = db.doc("accountPermissions/" + input.uid);
      const old = (await transaction.get(ref)).data();
      const aliasRef = db.doc("permissionManagement/private/accountNames/" + input.uid);
      const alias = (await transaction.get(aliasRef)).data();
      const studio = await readStudioBinding(db, transaction);
      const revision = old?.revision || 0;
      if (old && old.version !== 1) throw fail(409, "permissions_changed", "Die gespeicherte Zuordnung besitzt einen anderen Stand. Es wurde nichts überschrieben.");
      if (revision !== input.expectedRevision || (alias?.revision || 0) !== input.expectedNameRevision)
        throw fail(409, "permissions_changed", "Die Berechtigungen oder der interne Name wurden inzwischen geändert. Lade den aktuellen Stand neu.");
      if (input.uid === config.ownerUid)
        throw fail(409, "owner_protected", "Deine eigenen Befugnisse bleiben unverändert und werden hier nicht neu vergeben.");
      const before = configuredFlags(old);
      // homepageEdit ist genau dann gesetzt, wenn alle sechs Seitenrechte gesetzt sind.
      const next = Object.fromEntries(ASSIGNABLE_KEYS.map(key => [key, key === 'homepageEdit' ? pageKeys.every(page => input.permissions[page]) : input.permissions[key]]));
      const changed = ASSIGNABLE_KEYS.filter(key => before[key] !== next[key]);
      const displayName = input.displayName.trim();
      if (old && changed.length === 0 && old.enabled === input.enabled && (alias?.name || "") === displayName)
        return { saved: true, revision, unchanged: true };
      const updatedAt = Timestamp.now();
      if (!input.enabled || !next.djBroadcast) invalidateStudioBinding(db, transaction, Timestamp, input.uid, studio);
      transaction.set(ref, { version: 1, revision: revision + 1, enabled: input.enabled, ownerProtected: false,
        permissions: next, updatedAt, updatedBy: caller.uid });
      if ((alias?.name || "") !== displayName)
        transaction.set(aliasRef, { name: displayName, revision: (alias?.revision || 0) + 1, updatedAt });
      transaction.create(ref.collection("history").doc(randomUUID()), {
        revision: revision + 1, changedAt: updatedAt, changedBy: caller.uid,
        before: before, after: next, enabledBefore: old?.enabled === true, enabledAfter: input.enabled,
        nameBefore: alias?.name || "", nameAfter: displayName,
      });
      return { saved: true, revision: revision + 1 };
    });
  }
  async function setName(caller, input) {
    if (!exact(input, ["operation", "uid", "name", "expectedNameRevision"]) || !validUid(input.uid)
      || typeof input.name !== "string" || input.name.trim().length > 80 || /[\u0000-\u001f\u007f]/u.test(input.name)
      || !Number.isSafeInteger(input.expectedNameRevision) || input.expectedNameRevision < 0)
      throw fail(400, "invalid_request", "Bitte prüfe den internen Namen.");
    await manager(caller);
    let target;
    try { target = await auth.getUser(input.uid); } catch { throw fail(409, "account_unavailable", "Dieses Konto ist nicht mehr verfügbar."); }
    if (!target.email) throw fail(409, "account_unavailable", "Bitte wähle ein Konto mit E-Mail-Adresse.");
    return db.runTransaction(async transaction => {
      await manager(caller, transaction);
      const ref = db.doc("permissionManagement/private/accountNames/" + input.uid);
      const before = (await transaction.get(ref)).data();
      const currentRights = (await transaction.get(db.doc("accountPermissions/" + input.uid))).data();
      const name = input.name.trim(), revision = before?.revision || 0;
      if (revision !== input.expectedNameRevision) throw fail(409, "permissions_changed", "Der interne Name wurde inzwischen geändert. Lade die Kontenliste neu.");
      if (before && before.name === name) return { saved: true, nameRevision: revision };
      transaction.set(ref, { name, revision: revision + 1, updatedAt: Timestamp.now() });
      const unchanged = configuredFlags(currentRights);
      transaction.create(db.doc("accountPermissions/" + input.uid).collection("history").doc(randomUUID()), {
        revision: currentRights?.revision || 0, changedAt: Timestamp.now(), changedBy: caller.uid,
        before: unchanged, after: unchanged, enabledBefore: currentRights?.enabled === true,
        enabledAfter: currentRights?.enabled === true, nameBefore: before?.name || "", nameAfter: name,
      });
      return { saved: true, nameRevision: revision + 1 };
    });
  }
  async function history(caller, input) {
    if (!exact(input, ["operation", "uid"]) || !validUid(input.uid)) throw fail(400, "invalid_request", "Bitte wähle ein gültiges Konto.");
    await manager(caller);
    const rows = await db.collection("accountPermissions/" + input.uid + "/history").orderBy("changedAt", "desc").limit(20).get();
    return { entries: rows.docs.map(row => {
      const value = row.data();
      return { revision: value.revision, changedAt: value.changedAt.toMillis(), enabledBefore: value.enabledBefore,
        enabledAfter: value.enabledAfter, nameBefore: value.nameBefore, nameAfter: value.nameAfter,
        changes: [...CATALOG, { key: "musicUse", label: "Musikbestand nutzen (frühere Freigabe)" }]
          .filter(item => (item.key !== "musicUse" || Object.hasOwn(value.before, item.key) && Object.hasOwn(value.after, item.key))
            && (value.before[item.key] === true) !== (value.after[item.key] === true))
          .map(item => ({ label: item.label, granted: value.after[item.key] === true })) };
    }) };
  }
  async function handle(caller, input) {
    if (!input || typeof input !== "object" || Array.isArray(input)) throw fail(400, "invalid_request", "Bitte wähle eine gültige Verwaltungsaktion.");
    if (input.operation === "self" && (exact(input, ["operation"]) || exact(input, ["operation", "schemaVersion"]) && input.schemaVersion === 3)) return self(caller.uid);
    if (input.operation === "list") return list(caller, input);
    if (input.operation === "save") return save(caller, input);
    if (input.operation === "setName") return setName(caller, input);
    if (input.operation === "getEditorialBinding" && exact(input, ["operation", "uid"]))
      return bindings.get(caller, input.uid);
    if (input.operation === "setEditorialBinding" && exact(input, ["operation", "uid", "profileId", "expectedRevision"]))
      return bindings.set(caller, { uid: input.uid, profileId: input.profileId, expectedRevision: input.expectedRevision });
    if (input.operation === "history") return history(caller, input);
    throw fail(400, "invalid_request", "Diese Verwaltungsaktion ist unbekannt.");
  }
  return { handle };
}
module.exports = { createAccountPermissions };
