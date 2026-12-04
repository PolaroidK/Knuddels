// Bearbeitung der Teamprofile: Entwürfe, Formular, Foto und Speicherung lokal oder über Firebase.
import { editorMay } from './editor-permissions.js';
import { isLocalTeamPreview, normalizeProfile, readPreviewTeam, savePreviewTeam } from "./team-preview-data.js";
import { getRadioFirebaseClient } from "./firebase-client.js";
import { usesFirebaseEmulator, usesProductionPreview, allowsBrowserEditing } from "./firebase-environment.js";
import { richEditor } from './rich-content.js';
import { fromPlain, richPlain } from './content-contract.generated.mjs';
import { registerDrafts, draftsChanged, resumePage, editorBusy } from './editor-drafts.js';
import { photoEditor } from './team-photo-editor.js?v=73ce85dce2e5';
import { node, setPortrait } from './team-view.js';

const byId = id => document.getElementById(id);

// team() liefert den aktuell dargestellten Teamstand, render(data) stellt einen Stand dar, refresh() lädt den bestätigten Stand neu.
export function createTeamEditor({ team, isLoaded, view, render, refresh }) {
  const editor = byId("local-team-editor");
  const selection = byId("team-edit-member");
  const form = byId("team-profile-form");
  const feedback = byId("team-edit-feedback");
  const functionInput = byId("team-edit-function");
  const gender = byId("team-edit-gender");
  const photoInput = byId("team-edit-photo");
  const save = byId("team-edit-save");
  let selectedId = null;
  let draftRevision = 0;
  let functions = [];
  let photo = "";
  let photoSequence = 0;
  let initialized = false;
  let editBusy = false;
  let draftId = crypto.randomUUID();
  let pendingRequest = null;
  let workspace = null, profileDirty = false;
  const profileDrafts = new Map();
  let aboutEditor, musicEditor, alignment, draftState;

  function mayEdit() {
    return allowsBrowserEditing && (isLocalTeamPreview ? document.body.dataset.previewRole === "admin" : isLoaded() && (editorMay("teamProfilesEdit") || editorMay('teamDraft') || (editorMay("teamOwnEdit") || editorMay('teamOwnDraft')) && !!document.body.dataset.editorOwnProfile));
  }
  function mayEditProfile(id) { return mayEdit() && (isLocalTeamPreview || editorMay('teamProfilesEdit') || editorMay('teamDraft') || !!id && id === document.body.dataset.editorOwnProfile); }
  function mayPublishProfile(id) { return editorMay('teamProfilesEdit') || editorMay('teamOwnEdit') && !!id && id === document.body.dataset.editorOwnProfile; }
  const previewMode = () => document.body.dataset.editorMode === "preview";

  function markProfileDirty() { if (mayEdit() && !editBusy) { profileDirty = true; syncWorkspace(); draftsChanged(); } }
  function readProfileDraft() {
    const aboutContent = aboutEditor.get(), musicContent = musicEditor.get();
    return normalizeProfile({ id: selectedId || draftId, nick: byId("team-edit-name").value,
      functions, gender: gender.value, about: richPlain(aboutContent), music: richPlain(musicContent), aboutContent, musicContent, photo });
  }
  function displayProfile(id) {
    if (mayEdit() && previewMode()) {
      if (id === (selectedId || draftId) && profileDirty) try { return readProfileDraft(); } catch { /* Bestätigte Karte bleibt sichtbar. */ }
      for (const draft of profileDrafts.values()) if (draft.profile.id === id) return draft.profile;
    }
    return team().moderators.find(profile => profile.id === id);
  }
  // Karten der Ansicht: bestätigte Profile, in Bearbeitung und Vorschau ergänzt um lokale Entwürfe.
  function shownProfiles() {
    const shown = team().moderators.map(profile => displayProfile(profile.id) || profile);
    if (mayEdit() && ['edit', 'preview'].includes(document.body.dataset.editorMode)) {
      const local = new Map([...profileDrafts.values()].map(draft => [draft.profile.id, draft.profile]));
      if (profileDirty) try { const current = readProfileDraft(); local.set(current.id, current); } catch { /* Das ungültige Formular bleibt unverändert erreichbar. */ }
      for (const profile of local.values()) if (!shown.some(item => item.id === profile.id)) shown.push(profile);
    }
    return shown;
  }
  // Ein neuer Teamstand lädt einen unveränderten Editor neu oder verwirft eine entfernte Auswahl.
  function teamChanged() {
    const current = team();
    if (initialized && !profileDirty && !editBusy && selectedId && draftRevision !== (isLocalTeamPreview ? current.revision : current.profileRevision)) {
      if (current.moderators.some(profile => profile.id === selectedId)) loadEditor(selectedId, true);
      else { workspace = null; selectedId = null; initialized = false; }
    }
    syncWorkspace();
  }
  function rememberProfile() {
    if (initialized && profileDirty) profileDrafts.set(selectedId || "", { profile: readProfileDraft(), revision: draftRevision, request: pendingRequest, pendingFunction: functionInput.value });
  }
  function syncWorkspace() {
    const current = team();
    const enabled = mayEdit() && document.body.dataset.editorMode === "edit";
    save.textContent = isLocalTeamPreview || mayPublishProfile(selectedId) ? 'Profil speichern' : 'Zur Freigabe einreichen';
    byId("team-edit-new").disabled = !mayEdit() || editBusy || editorBusy('pages');
    editor.hidden = !(enabled && workspace === "profile");
    byId("team-members").hidden = enabled && !!workspace;
    document.body.dataset.teamWorkspace = String(enabled && !!workspace);
    const revision = isLocalTeamPreview ? current.revision : current.profileRevision;
    draftState.textContent = profileDirty ? (revision > draftRevision ? 'Das Team wurde inzwischen geändert. Dein Entwurf bleibt erhalten. Bitte verwerfen und neu laden.' : 'Entwurf – noch nicht gespeichert.') : '';
    draftState.hidden = !profileDirty;
  }
  function openTeamEditor(id) {
    if (!mayEditProfile(id) || editBusy || editorBusy('pages')) return;
    view.close();
    if (!loadEditor(id)) return; workspace = "profile"; syncWorkspace(); draftsChanged();
    byId("team-edit-name").focus();
  }
  // Kartenklick: eigene Profile bearbeiten, sonst ansehen (in der Vorschau als Entwurfsansicht).
  function activate(id, card) {
    const current = displayProfile(id);
    if (mayEditProfile(id) && !previewMode()) { window.dispatchEvent(new Event('radio:editor-begin-workspace')); openTeamEditor(id); }
    else if (current) view.openProfile(current, card, { previewing: mayEdit() && previewMode() });
  }
  const cardMode = id => mayEditProfile(id) && !previewMode();

  function refreshEditorOptions() {
    const current = team();
    selection.replaceChildren(...current.moderators.filter(profile => mayEditProfile(profile.id)).map(profile => new Option(profile.nick, profile.id)));
    if (selectedId === "" && (isLocalTeamPreview || editorMay('teamProfilesEdit') || editorMay('teamDraft'))) selection.add(new Option("Neues Mitglied", ""));
    selection.value = selectedId ?? current.moderators[0]?.id ?? "";
    const suggestions = [...new Set(["Inhaber", "Moderator", "Redakteur", ...current.moderators.flatMap(profile => profile.functions)])];
    byId("team-function-suggestions").replaceChildren(...suggestions.map(value => new Option(value, value)));
    if (!initialized) loadEditor(selection.value);
  }

  function renderFunctions() {
    const list = byId("team-edit-functions");
    list.replaceChildren();
    functions.forEach((value, index) => {
      const item = node("li");
      const remove = node("button", "", "×");
      remove.type = "button";
      remove.setAttribute("aria-label", `${value} entfernen`);
      remove.addEventListener("click", () => {
        functions.splice(index, 1); markProfileDirty();
        functionInput.setCustomValidity("");
        renderFunctions();
        functionInput.focus();
        feedback.textContent = "";
      });
      item.append(node("span", "", value), remove);
      list.appendChild(item);
    });
  }

  function updatePhoto() {
    setPortrait(byId("team-edit-photo-preview"), { photo, gender: gender.value });
    alignment.setPhoto(photo);
    byId("team-edit-photo-remove").disabled = !photo;
  }

  function loadEditor(id, force = false, afterCommit = false) {
    if (!mayEditProfile(id)) return false;
    if (editBusy && !force && !afterCommit) return false;
    try { if (!force) rememberProfile(); } catch (error) { feedback.textContent = error.message; selection.value = selectedId; return false; }
    if (force) profileDrafts.delete(id || "");
    const current = team();
    const cached = !force && profileDrafts.get(id || "");
    const profile = cached ? cached.profile : current.moderators.find(item => item.id === id);
    selectedId = id === "" ? "" : profile?.id || "";
    draftRevision = cached ? cached.revision : isLocalTeamPreview ? current.revision : current.profileRevision ?? 0;
    draftId = profile?.id || crypto.randomUUID();
    pendingRequest = cached ? cached.request : null;
    profileDirty = !!cached;
    initialized = true;
    if (!profile && !Array.from(selection.options).some(option => option.value === "")) {
      selection.add(new Option("Neues Mitglied", ""));
    }
    selection.value = selectedId;
    byId("team-edit-name").value = profile?.nick || "";
    gender.value = profile?.gender || "unspecified";
    aboutEditor.set(profile?.aboutContent || fromPlain(profile?.about || ''));
    musicEditor.set(profile?.musicContent || fromPlain(profile?.music || ''));
    functions = [...(profile?.functions || [])];
    photo = profile?.photo || "";
    photoSequence++;
    photoInput.value = "";
    save.disabled = false;
    functionInput.value = cached?.pendingFunction || "";
    functionInput.setCustomValidity("");
    byId("team-edit-confirm").hidden = true;
    byId("team-edit-remove").hidden = !profile || !(isLocalTeamPreview || editorMay('teamProfilesEdit') || editorMay('teamDraft'));
    feedback.textContent = "";
    renderFunctions();
    updatePhoto();
    syncWorkspace(); return true;
  }

  function addFunction() {
    const value = functionInput.value.trim();
    if (!value) return true;
    if (!functions.some(item => item.toLocaleLowerCase("de") === value.toLocaleLowerCase("de"))) {
      if (functions.length >= 8) {
        functionInput.setCustomValidity("Bitte verwende höchstens acht Funktionen pro Mitglied.");
        functionInput.reportValidity();
        return false;
      }
      functions.push(value); markProfileDirty();
    }
    functionInput.value = "";
    renderFunctions();
    return true;
  }

  function latestTeam() {
    const current = readPreviewTeam();
    if (current.revision !== draftRevision) throw new Error("Das Team wurde inzwischen geändert. Bitte lade das Profil mit „Änderungen verwerfen“ neu.");
    return current;
  }

  function commit(data, id, removed = false) {
    const saved = savePreviewTeam(data);
    profileDrafts.delete(selectedId || ''); selectedId = id; profileDirty = false; initialized = false;
    render(saved);
    loadEditor(id, !removed, true);
    window.dispatchEvent(new CustomEvent("radio:team-data", { detail: { data: saved } }));
    byId("team-status").textContent = saved.moderators.length ? "" : "Das Team stellt sich bald vor.";
  }

  function editingError(error) {
    if (error instanceof TypeError) return 'Die Änderung konnte nicht bestätigt werden. Dein Entwurf bleibt erhalten. Bitte versuche es erneut.';
    if (error?.code?.includes("permission-denied") || error?.code?.includes("unauthenticated")) return "Nicht berechtigt. Bitte melde dich als Admin an.";
    if (error?.code && !["aborted", "already-exists", "invalid-argument", "resource-exhausted", "not-found", "failed-precondition"]
      .some(code => error.code.endsWith(code))) return "Die Änderung konnte nicht bestätigt werden. Bitte versuche es erneut.";
    return error.message || "Die Änderung konnte nicht gespeichert werden.";
  }

  async function remoteCommit(operation, profile) {
    if (operation === 'saveProfile' && !Object.hasOwn(team(), 'contentRevision')) {
      const formatted = [profile.aboutContent, profile.musicContent].some(content => content?.blocks.some(block => block.type !== 'paragraph' || block.runs.some(run => run.strong || run.em)));
      if (formatted) throw new Error('Formatierte Profile benötigen die vorbereiteten Firebase-Dienste. Es wurde nichts gespeichert.');
      profile = { ...profile }; delete profile.aboutContent; delete profile.musicContent;
    }
    const payload = { operation, expectedRevision: draftRevision,
      ...(operation === "saveProfile" ? { profile } : { profileId: selectedId }) };
    const key = JSON.stringify(payload);
    if (!pendingRequest || pendingRequest.key !== key) pendingRequest = { key, payload: { ...payload, commandId: crypto.randomUUID().replaceAll("-", "") } };
    const client = await getRadioFirebaseClient();
    if (!client || !mayEdit()) throw new Error("Bitte melde dich als Admin an.");
    const identity = client.auth.currentUser;
    const draftOnly = operation === 'removeProfile' ? !editorMay('teamProfilesEdit') : !mayPublishProfile(profile.id);
    const response = draftOnly ? await client.callable('submitEditorialDraft')({ id: pendingRequest.payload.commandId, kind: 'team', payload: pendingRequest.payload }) : await client.callable("submitModeratorChange")(pendingRequest.payload);
    if (!mayEdit() || client.auth.currentUser !== identity) return;
    if (draftOnly) { if (response.data?.state !== 'pending') throw new Error('Die Einreichung wurde nicht bestätigt.'); profileDirty = false; profileDrafts.delete(selectedId || ''); pendingRequest = null; loadEditor(selectedId, true, true); return 'pending'; }
    if (response.data?.state !== "applied") throw new Error("Die Speicherung wurde noch nicht bestätigt. Bitte versuche es erneut.");
    const nextId = operation === "saveProfile" ? profile.id : "";
    const saved = await refresh();
    if (!mayEdit() || client.auth.currentUser !== identity) return;
    if (!saved) throw new Error("In Firebase gespeichert. Die Ansicht konnte noch nicht geladen werden. Bitte versuche es erneut oder lade die Seite neu.");
    if (Number.isSafeInteger(response.data.resultRevision) && team().profileRevision < response.data.resultRevision) throw new Error('Gespeichert, aber noch nicht neu geladen. Dein Entwurf bleibt erhalten. Bitte erneut versuchen.');
    profileDirty = false; profileDrafts.delete(selectedId || "");
    loadEditor(nextId || team().moderators[0]?.id || "", operation === 'saveProfile', true);
  }

  async function edit(action) {
    if (editBusy || !mayEdit()) return;
    editBusy = true;
    draftsChanged();
    const controls = [...editor.querySelectorAll("button, input, select, textarea")].map(control => [control, control.disabled]);
    controls.forEach(([control]) => { control.disabled = true; });
    aboutEditor.disabled(true); musicEditor.disabled(true);
    form.setAttribute("aria-busy", "true");
    try { await action(); }
    catch (error) { feedback.textContent = editingError(error); }
    finally {
      editBusy = false;
      form.setAttribute("aria-busy", "false");
      controls.forEach(([control, disabled]) => { control.disabled = disabled; });
      aboutEditor.disabled(false); musicEditor.disabled(false);
      byId("team-edit-photo-remove").disabled = !photo;
      syncWorkspace(); draftsChanged();
    }
  }

  function bind() {
    editor.hidden = true;
    byId("team-editor-storage-note").textContent = isLocalTeamPreview ? "Lokale Vorschau · Änderungen bleiben in diesem Browser."
      : usesFirebaseEmulator ? "Lokale Firebase-Testumgebung · Testdaten werden gespeichert."
        : usesProductionPreview ? "Mit Firebase verbunden · Änderungen werden dauerhaft gespeichert." : "";
    aboutEditor = richEditor(byId('team-edit-about'), 1200, markProfileDirty);
    musicEditor = richEditor(byId('team-edit-music'), 300, markProfileDirty);
    editor.addEventListener('rich:error', event => { feedback.textContent = event.detail; });
    alignment = photoEditor({ root: byId('team-photo-adjust'), enabled: () => mayEdit() && !editBusy,
      apply: data => { photoSequence++; photo = data; photoInput.value = ''; save.disabled = false; markProfileDirty(); updatePhoto(); feedback.textContent = 'Ausrichtung übernommen. Mit „Profil speichern“ speichern.'; } });
    draftState = node('p', 'auth-message'); draftState.id = 'team-edit-draft-state'; draftState.setAttribute('role', 'status'); form.before(draftState);
    registerDrafts('team', () => {
      const entries = new Map([...profileDrafts].map(([id, draft]) => [id, { key: 'team:' + id, label: 'Team · ' + (draft.profile.nick || 'Neues Mitglied'), busy: editBusy, resume: () => { if (resumePage('team')) openTeamEditor(id); } }]));
      if (profileDirty) entries.set(selectedId || '', { key: 'team:' + (selectedId || ''), label: 'Team · ' + (byId('team-edit-name').value || 'Neues Mitglied'), busy: editBusy, resume: () => { if (resumePage('team')) openTeamEditor(selectedId || ''); } });
      return { busy: editBusy, drafts: [...entries.values()] };
    });

    for (const type of ['input', 'change']) form.addEventListener(type, event => { if (!event.target.closest('#team-photo-adjust')) markProfileDirty(); });
    byId("team-editor-close").addEventListener("click", () => { if (editBusy) return; try { rememberProfile(); workspace = null; syncWorkspace(); render(team()); draftsChanged(); } catch (error) { feedback.textContent = error.message; } });
    byId("team-edit-preview").addEventListener("click", () => { if (!mayEdit() || editBusy) return; try { const profile = readProfileDraft(); if (!profile.nick) throw new Error("Bitte gib einen Namen ein."); window.dispatchEvent(new Event('radio:editor-preview-request')); view.openProfile(profile, byId("team-edit-preview"), { returnToEditing: true, previewing: true }); } catch (error) { feedback.textContent = error.message; } });
    window.addEventListener("radio:editingchange", () => { if (isLoaded()) render(team()); else syncWorkspace(); });

    selection.addEventListener("change", () => loadEditor(selection.value));
    byId("team-edit-new").addEventListener("click", () => { window.dispatchEvent(new Event('radio:editor-begin-workspace')); openTeamEditor(""); });
    byId("team-function-add").addEventListener("click", () => { addFunction(); functionInput.focus(); });
    functionInput.addEventListener("input", () => functionInput.setCustomValidity(""));
    functionInput.addEventListener("keydown", event => {
      if (event.key === "Enter") { event.preventDefault(); addFunction(); }
    });
    gender.addEventListener("change", updatePhoto);
    byId("team-edit-photo-remove").addEventListener("click", () => {
      photoSequence++;
      photo = ""; markProfileDirty();
      photoInput.value = "";
      save.disabled = false;
      updatePhoto();
      feedback.textContent = "";
    });
    photoInput.addEventListener("change", async () => {
      const file = photoInput.files[0];
      if (!file) return;
      const sequence = ++photoSequence;
      save.disabled = true;
      try {
        if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 20 * 1024 * 1024) {
          throw new Error("Bitte wähle ein PNG-, JPG- oder WebP-Bild mit höchstens 20 MB.");
        }
        const data = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(new Error("Das Bild konnte nicht gelesen werden."));
          reader.readAsDataURL(file);
        });
        const image = new Image();
        image.src = data;
        await image.decode();
        if (image.naturalWidth * image.naturalHeight > 16_000_000) throw new Error("Bitte wähle ein Bild mit höchstens 16 Megapixeln.");
        if (sequence !== photoSequence) return;
        photo = data; markProfileDirty();
        updatePhoto();
        feedback.textContent = "";
      } catch (error) {
        if (sequence !== photoSequence) return;
        photoInput.value = "";
        feedback.textContent = error.message || "Das Bild konnte nicht gelesen werden.";
      } finally {
        if (sequence === photoSequence) save.disabled = false;
      }
    });

    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (!mayEdit() || editBusy || save.disabled || !form.reportValidity() || !addFunction()) return;
      let aboutContent, musicContent;
      try { aboutContent = aboutEditor.get(); musicContent = musicEditor.get(); } catch (error) { feedback.textContent = error.message; return; }
      const profile = normalizeProfile({ id: selectedId || draftId,
        nick: byId("team-edit-name").value, functions, gender: gender.value,
        about: richPlain(aboutContent), music: richPlain(musicContent), aboutContent, musicContent, photo });
      await edit(async () => {
        if (!isLocalTeamPreview) {
          feedback.textContent = "Profil wird gespeichert …";
          const result = await remoteCommit("saveProfile", profile);
          feedback.textContent = result === 'pending' ? "Zur Freigabe eingereicht." : "Profil gespeichert.";
          return;
        }
        const current = latestTeam();
        const index = current.moderators.findIndex(item => item.id === selectedId);
        if (index >= 0) current.moderators[index] = profile;
        else current.moderators.push(profile);
        commit(current, profile.id);
        feedback.textContent = "Profil lokal gespeichert.";
      });
    });
    byId("team-edit-cancel").addEventListener("click", () => edit(async () => {
      if (isLocalTeamPreview) render(readPreviewTeam());
      else if (!await refresh()) throw new Error("Das Team konnte nicht geladen werden. Dein Entwurf bleibt erhalten.");
      profileDirty = false; loadEditor(selectedId, true);
    }));
    window.addEventListener("radio:editor-access", () => {
      if (mayEdit()) { if (isLoaded()) refreshEditorOptions(); syncWorkspace(); return; }
      view.closePreview();
      workspace = null; profileDrafts.clear(); profileDirty = false; initialized = false; selectedId = null; pendingRequest = null; photoSequence++;
      form.reset(); photo = ""; functions = []; aboutEditor.set(); musicEditor.set(); renderFunctions(); updatePhoto(); syncWorkspace();
      draftsChanged();
    });
    byId("team-edit-remove").addEventListener("click", () => {
      byId("team-edit-confirm-text").textContent = `${team().moderators.find(item => item.id === selectedId)?.nick} aus dem Team entfernen?`;
      byId("team-edit-confirm").hidden = false;
      byId("team-edit-confirm-cancel").focus();
    });
    byId("team-edit-confirm-cancel").addEventListener("click", () => {
      byId("team-edit-confirm").hidden = true;
      byId("team-edit-remove").focus();
    });
    byId("team-edit-confirm-remove").addEventListener("click", () => edit(async () => {
      if (!isLocalTeamPreview) {
        feedback.textContent = "Mitglied wird entfernt …";
        const result = await remoteCommit("removeProfile");
        feedback.textContent = result === 'pending' ? "Zur Freigabe eingereicht." : "Mitglied entfernt.";
        return;
      }
      const current = latestTeam();
      current.moderators = current.moderators.filter(item => item.id !== selectedId);
      commit(current, current.moderators[0]?.id || "", true);
      feedback.textContent = "Mitglied lokal entfernt.";
    }));
    window.addEventListener("storage", event => {
      if (isLocalTeamPreview && event.key === "radio-mischwerk.team-preview.v1") refresh();
    });
  }

  return { bind, activate, cardMode, shownProfiles, teamChanged, refreshEditorOptions };
}
