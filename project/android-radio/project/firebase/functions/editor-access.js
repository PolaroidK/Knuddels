"use strict";

const { eligibleNicks } = require('./studio-roster');
const { ASSIGNABLE_KEYS, PAGE_KEYS, PAGE_DRAFT_KEYS } = require("./permissions");

// Serverseitige Zugriffsprüfung der Redaktion: Rollen für Sendeplan, Team und Seiten sowie die Zugangsabfragen.
function createEditorAccess({ db, getAuth, HttpsError, permissions, identity }) {
  async function scheduleRole(request) {
    const uid = request.auth?.uid;
    if (!uid || request.auth?.token?.email_verified !== true)
      throw new HttpsError("unauthenticated", "Bitte melde dich mit einem bestätigten Konto an.");
    const value = await permissions.get(uid);
    if (!value.scheduleEdit) {
      const own = await identity.read(uid, null, 'scheduleOwnEdit');
      return { ...own, ownOnly: true, isOwner: false, role: 'scheduleEditor' };
    }
    const isOwner = await permissions.isManager(uid);
    return { uid, isOwner, role: isOwner ? "admin" : "scheduleEditor" };
  }

  async function editorCapability(request, capability) {
    const uid = request.auth?.uid;
    if (!uid || request.auth?.token?.email_verified !== true)
      throw new HttpsError("unauthenticated", "Bitte melde dich mit einem bestätigten Konto an.");
    const isOwner = await permissions.isManager(uid);
    if (capability === "owner" ? !isOwner : !(await permissions.get(uid))[capability])
      throw new HttpsError("permission-denied", "Für diesen Bereich ist dein Konto nicht freigegeben.");
    return { uid, isOwner, role: isOwner ? "admin" : "editor" };
  }

  async function authorizeDraftList(uid) {
    const rights=await permissions.get(uid);
    if (![...Object.values(PAGE_KEYS),...Object.values(PAGE_DRAFT_KEYS),'scheduleEdit','scheduleDraft','scheduleOwnEdit','scheduleOwnDraft','teamProfilesEdit','teamOwnEdit','teamDraft','teamOwnDraft'].some(key=>rights[key]))
      throw new HttpsError('permission-denied','Für die Entwurfsübersicht ist dein Konto nicht freigegeben.');
  }

  async function scheduleEditorAccess(request) {
    if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Bitte melde dich an.");
    const value = await permissions.get(request.auth.uid);
    let own = null;
    if (request.auth.token?.email_verified === true && (value.scheduleOwnEdit || value.scheduleOwnDraft) && !value.scheduleEdit && !value.scheduleDraft) {
      try { own = await identity.read(request.auth.uid, null, value.scheduleOwnEdit ? 'scheduleOwnEdit' : 'scheduleOwnDraft'); }
      catch (error) { if (error.code !== 'failed-precondition') throw error; }
    }
    const allowed = request.auth.token?.email_verified === true && (value.scheduleEdit || value.scheduleDraft || !!own);
    const draftOnly = !value.scheduleEdit && (value.scheduleDraft || !value.scheduleOwnEdit && !!own);
    const options = allowed && request.data?.moderatorOptions === true
      ? own ? [own.nick] : await eligibleNicks({ db, auth: getAuth(), permissions }) : undefined;
    return { allowed, role: allowed ? await permissions.isManager(request.auth.uid) ? "admin" : "scheduleEditor" : null, capability: "schedule",
      ...(draftOnly ? { draftOnly: true } : {}), ...(own ? { ownNick: own.nick, ownOnly: true } : {}), ...(options ? { moderatorOptions: options } : {}) };
  }

  async function moderatorEditorAccess(request) {
    if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Bitte melde dich an.");
    const value = await permissions.get(request.auth.uid);
    const verified = request.auth.token?.email_verified === true;
    const capabilities = Object.fromEntries(ASSIGNABLE_KEYS.map(key => [key, verified && value[key]]));
    const canManageModerators = verified && await permissions.isManager(request.auth.uid);
    const allowed = canManageModerators || ["homepageEdit", ...Object.values(PAGE_KEYS), ...Object.values(PAGE_DRAFT_KEYS), "designManage", "teamProfilesEdit", "teamOwnEdit", "teamDraft", "teamOwnDraft", "chartsView", "chartsManage"].some(key => capabilities[key]);
    let ownProfileId = null;
    if (verified && !capabilities.teamProfilesEdit && (capabilities.teamOwnEdit || !capabilities.teamDraft && capabilities.teamOwnDraft)) {
      try { ownProfileId = (await identity.read(request.auth.uid, null, capabilities.teamOwnEdit ? 'teamOwnEdit' : 'teamOwnDraft')).profileId; }
      catch (error) { if (error.code !== 'failed-precondition') throw error; }
    }
    return { allowed, role: allowed ? canManageModerators ? "admin" : "editor" : null,
      capability: "moderators", capabilities, ownProfileId, canManageModerators };
  }

  return { scheduleRole, editorCapability, authorizeDraftList, scheduleEditorAccess, moderatorEditorAccess };
}

module.exports = { createEditorAccess };
