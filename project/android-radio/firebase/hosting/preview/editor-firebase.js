import { editorMay, setEditorPermissions, pagePermissionKeys, pageDraftPermissionKeys } from './editor-permissions.js';
import { getRadioFirebaseClient } from "./firebase-client.js";
import { isLocalTeamPreview, readPreviewTeam } from "./team-preview-data.js";
import { allowsBrowserEditing } from "./firebase-environment.js";
import { registerDrafts, draftsChanged, resumePage, editorBusy } from './editor-drafts.js';

function localTeamNicks() {
  try { return readPreviewTeam().moderators.map(value => value.nick); } catch { return []; }
}

const authMessage = document.getElementById("auth-message");
const loginForm = document.getElementById("editor-login-form");
const accountPanel = document.getElementById("drawer-account");
const roleLabel = document.getElementById("drawer-role-label");
const passwordInput = document.getElementById("editor-password");
const scheduleFormHost = document.getElementById("schedule-edit-form");

let client = null;
let access = { schedule: false, moderators: false, role: null };
let team = { revision: 0, moderators: [] };
let polling = new Map();
let accountGeneration = 0;
let moderatorOptions = [];
let stopPermissionWatch, watchedPermissionUid = '', permissionReadRunning = false, permissionReadAgain = false;
function stopPermissionUpdates() { stopPermissionWatch?.(); stopPermissionWatch = null; watchedPermissionUid = ''; }
async function watchPermissions(uid, generation) {
  if (watchedPermissionUid === uid) return;
  stopPermissionUpdates(); watchedPermissionUid = uid;
  try {
    const { doc, onSnapshot } = await import('https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js');
    if (generation !== accountGeneration || client?.auth.currentUser?.uid !== uid || watchedPermissionUid !== uid) return;
    stopPermissionWatch = onSnapshot(doc(client.db, 'accountPermissions', uid), async () => {
      if (generation !== accountGeneration || client?.auth.currentUser?.uid !== uid) return;
      if (permissionReadRunning) { permissionReadAgain = true; return; }
      permissionReadRunning = true;
      try {
        do { permissionReadAgain = false; await checkAccess(generation); }
        while (permissionReadAgain && generation === accountGeneration && client?.auth.currentUser?.uid === uid);
      } catch (error) {
        if (generation === accountGeneration && /permission-denied|unauthenticated/.test(error?.code || '')) setCapabilities(false, false, null);
        // Ein Netzfehler löscht keine Entwürfe und erzeugt keine zusätzliche Freigabe.
      } finally { permissionReadRunning = false; }
    }, () => { if (generation === accountGeneration) setCapabilities(false, false, null); });
  } catch { if (watchedPermissionUid === uid) watchedPermissionUid = ''; }
}

function callable(name, payload) {
  if (!client) throw new Error("Firebase ist auf dieser Vorschauadresse nicht verfügbar.");
  return client.callable(name)(payload || {}).then((result) => result.data);
}

function errorMessage(error) {
  const code = error?.code || "";
  if (["auth/invalid-credential", "auth/wrong-password", "auth/user-not-found", "auth/invalid-email"].includes(code)) return "E-Mail-Adresse oder Passwort stimmen nicht.";
  if (code === "auth/too-many-requests") return "Zu viele Anmeldeversuche. Bitte warte einige Minuten.";
  if (code.includes("permission-denied") || code.includes("unauthenticated")) return "Nicht berechtigt";
  if (code.includes("failed-precondition")) return error.message || "Die Änderung kann gerade nicht übernommen werden.";
  if (code.includes("invalid-argument")) return error.message || "Bitte prüfe deine Eingaben.";
  if (code.includes("aborted")) return error.message || "Der Stand wurde inzwischen geändert. Bitte verwerfen und neu laden.";
  return "Die Firebase-Schnittstelle ist gerade nicht erreichbar. Bitte versuche es später erneut.";
}

function editorName(user) {
  // Nur die bereits serverseitig freigegebenen Konten begrüßen; keine frei wählbare Identität.
  return typeof user?.displayName === 'string' && user.displayName.trim()
    ? user.displayName.trim().split(/\s+/u)[0] : 'Redaktion';
}
function presentAccount(role, name, demo = false) {
  const signedIn = !!role;
  loginForm.hidden = signedIn;
  accountPanel.hidden = !signedIn;
  accountPanel.style.display = signedIn ? "block" : "none";
  document.getElementById("drawer-title").textContent = signedIn ? demo ? "Redaktionsvorschau" : `Willkommen, ${name}!` : "Willkommen zurück.";
  document.getElementById("drawer-description").hidden = signedIn;
  roleLabel.textContent = signedIn ? `${demo ? "Vorschaurolle" : "Angemeldet"}: ${role === "admin" ? "Freigegebene Aufgaben" : "Sendeplan bearbeiten"}` : "";
  if (signedIn) document.body.dataset.editorName = demo ? "Redaktionsvorschau" : name;
  else delete document.body.dataset.editorName;
}
function setCapabilities(schedule, moderators, role, capabilities = {}, scope = {}) {
  setEditorPermissions({ ...capabilities, scheduleEdit: schedule, manageModerators: moderators });
  if (typeof scope.ownProfileId === 'string') document.body.dataset.editorOwnProfile = scope.ownProfileId; else delete document.body.dataset.editorOwnProfile;
  if (typeof scope.ownNick === 'string') document.body.dataset.editorOwnNick = scope.ownNick; else delete document.body.dataset.editorOwnNick;
  document.body.dataset.editorScheduleDraftOnly = String(scope.scheduleDraftOnly === true);
  access = { schedule, moderators, role };
  if (role) document.body.dataset.editorRole = role; else delete document.body.dataset.editorRole;
  presentAccount(role, editorName(client?.auth.currentUser));
  window.dispatchEvent(new CustomEvent("radio:editor-access", { detail: { role: role || null, moderators } }));
  if (role) window.dispatchEvent(new Event("radio:editor-authenticated"));
  if (!role) { scheduleFormHost.hidden = true; polling.forEach(timer => clearInterval(timer)); polling.clear(); moderatorOptions = []; }
  if (schedule) window.radioRefreshSchedule?.({ force: false });
  if (moderators) window.dispatchEvent(new Event("radio:team-refresh"));
}
window.addEventListener("radio:demo-access", () => {
  if (!isLocalTeamPreview) return;
  const role = document.body.dataset.previewRole;
  presentAccount(role, "", true);
  window.dispatchEvent(new CustomEvent("radio:editor-access", {detail:{role:role || null,demo:true}}));
  if (role) window.dispatchEvent(new Event("radio:editor-authenticated"));
});

async function checkAccess(generation = accountGeneration) {
  const identity=client?.auth.currentUser;
  const [scheduleCheck, moderatorCheck] = await Promise.allSettled([
    callable("getScheduleEditorAccess", { moderatorOptions: true }),
    callable("getModeratorEditorAccess"),
  ]);
  if(generation!==accountGeneration||client?.auth.currentUser!==identity||!identity||identity.isAnonymous)return;
  // Ein ausgefallener Bereich vergibt keine Rechte und darf andere Bereiche nicht sperren.
  if (scheduleCheck.status === 'rejected' && moderatorCheck.status === 'rejected') {
    setCapabilities(false, false, null);
    throw scheduleCheck.reason;
  }
  const scheduleResult = scheduleCheck.status === 'fulfilled' ? scheduleCheck.value : {};
  const moderatorResult = moderatorCheck.status === 'fulfilled' ? moderatorCheck.value : {};
  const schedule = scheduleResult.allowed === true;
  moderatorOptions = Array.isArray(scheduleResult.moderatorOptions) ? scheduleResult.moderatorOptions : [];
  const moderators = false;
  const capabilities = moderatorResult.capabilities || {};
  const editorial = ['homepageEdit',...Object.values(pagePermissionKeys),...Object.values(pageDraftPermissionKeys),'designManage','teamProfilesEdit','teamOwnEdit','teamDraft','teamOwnDraft','chartsView','chartsManage'].some(key => capabilities[key] === true);
  const role = editorial || moderators ? 'admin' : schedule ? 'scheduleEditor' : null;
  void watchPermissions(identity.uid, generation);
  if (!role) {
    setCapabilities(false, false, null);
    throw Object.assign(new Error("Nicht berechtigt"), { code: "functions/permission-denied" });
  }
  setCapabilities(schedule, moderators, role, capabilities, {ownProfileId: moderatorResult.ownProfileId, ownNick: scheduleResult.ownOnly ? scheduleResult.ownNick : null, scheduleDraftOnly: scheduleResult.draftOnly});
}

window.addEventListener("radio:editor-login", async (event) => {
  const generation=++accountGeneration;
  setCapabilities(false, false, null);
  authMessage.textContent = "Anmeldung wird geprüft …";
  try {
    client = await getRadioFirebaseClient();
    if (!client) throw new Error("Die Anmeldung ist nur auf der veröffentlichten Homepage verfügbar.");
    await client.signInEditor(event.detail.email, event.detail.password);
    if(generation!==accountGeneration)return;
    passwordInput.value = "";
    await checkAccess(generation);
    authMessage.textContent = "";
  } catch (error) {
    if(generation!==accountGeneration)return;
    passwordInput.value = "";
    const message = errorMessage(error);
    authMessage.textContent = message;
    if (message === "Nicht berechtigt") setCapabilities(false, false, null);
  }
});

window.addEventListener("radio:editor-signout", async () => {
  stopPermissionUpdates();
  const generation=++accountGeneration;setCapabilities(false,false,null);
  try {
    if (!client) client = await getRadioFirebaseClient();
    await client?.signOut();
    delete document.body.dataset.previewRole;
  } finally {
    if(generation!==accountGeneration)return;
    setCapabilities(false, false, null);
    authMessage.textContent = "";
  }
});

client = await getRadioFirebaseClient().catch(() => null);
client?.onUserChanged(user => {
  if (!user || user.isAnonymous || watchedPermissionUid && watchedPermissionUid !== user.uid) {
    stopPermissionUpdates(); setCapabilities(false, false, null);
  }
});
if (client?.auth.currentUser && !client.auth.currentUser.isAnonymous) {
  try {
    await checkAccess();
  } catch {
    setCapabilities(false, false, null);
  }
} else {
  setCapabilities(false, false, null);
}

function scheduleContext() {
  return window.radioScheduleEditorContext?.() || { week: "", day: "", revision: 0, entries: [] };
}

const scheduleDrafts = new Map();
let currentScheduleDraft = null;
let scheduleBusy=false,pendingScheduleResume=null;
const demoScheduleKey = "radio-mischwerk.schedule-preview.v1";
registerDrafts('schedule',()=>({busy:scheduleBusy,drafts:[...scheduleDrafts.values()].filter(draft=>draft.dirty).map(draft=>({key:'schedule:'+draft.key,label:'Sendeplan · '+draft.day+' · '+(draft.topic||'Neue Sendung'),busy:scheduleBusy,resume:()=>{if(scheduleBusy||!resumePage('sendeplan'))return;pendingScheduleResume=draft.key;window.dispatchEvent(new CustomEvent('radio:schedule-select',{detail:{day:draft.day}}));resumeScheduleDraft();}}))}));
function resumeScheduleDraft(){const draft=scheduleDrafts.get(pendingScheduleResume),context=scheduleContext();if(draft&&context.ready&&context.week===draft.week&&context.day===draft.day){pendingScheduleResume=null;renderScheduleEditor(draft.id||'new');}}
function mayEditSchedule() { return allowsBrowserEditing && (isLocalTeamPreview ? ["admin","scheduleEditor"].includes(document.body.dataset.previewRole) : access.schedule); }
function placeScheduleEditor() {
  if (!currentScheduleDraft) return;
  const row = [...document.querySelectorAll(".schedule-entry")].find(row=>row.dataset.entryId===String(currentScheduleDraft.id));
  if (row) row.after(scheduleFormHost); else document.getElementById("schedule-editor-content").append(scheduleFormHost);
}
function closeScheduleEditor() { if(scheduleBusy)return;scheduleFormHost.hidden = true; currentScheduleDraft = null;draftsChanged(); }
function renderScheduleEditor(id = "new", discard = false) {
  if (!mayEditSchedule()||scheduleBusy||editorBusy('pages')) return;
  const context = scheduleContext();
  if (!context.ready) return;
  const selected = context.entries.find(entry=>String(entry.id)===String(id));
  const key = [context.week,context.day,id].join("|");
  if (discard) scheduleDrafts.delete(key);
  let draft = scheduleDrafts.get(key);
  if(draft&&!draft.dirty&&draft.revision!==context.revision){scheduleDrafts.delete(key);draft=null;}
  if (!draft) {
    draft = { key, id:selected?.id || "", week:context.week, day:context.day, revision:context.revision,
      date:selected?.date || context.day, start:selected?.start || "12:00", end:selected?.end || "14:00",
      nick:selected?.moderator || "", topic:selected?.topic || "", dirty:false, command:null };
    scheduleDrafts.set(key,draft);
  }
  currentScheduleDraft = draft;
  scheduleFormHost.replaceChildren();scheduleFormHost.hidden=false;
  const top=document.createElement("div");top.className="workspace-top";
  const title=document.createElement("h3");title.textContent=selected?"Sendung bearbeiten":"Neue Sendung";
  const close=document.createElement("button");close.type="button";close.className="panel-button panel-button-secondary";close.textContent="Zurück zum Plan";close.addEventListener("click",closeScheduleEditor);top.append(title,close);
  const form=document.createElement("form");form.className="auth-form schedule-editor-fields";
  const controls={};
  function field(text,name,type) {
    const wrap=document.createElement("label");wrap.textContent=text;const input=document.createElement(type==="select"?"select":"input");
    if(type!=="select")input.type=type;input.id="schedule-edit-"+name;input.required=true;
    if(type==="time")input.step="3600";
    if(name==="topic")input.maxLength=80;
    controls[name]=input;wrap.append(input);return wrap;
  }
  const fields=document.createElement("div");fields.className="schedule-editor-grid";
  fields.append(field("Datum","date","date"),field("Beginn","start","time"),field("Ende","end","time"),field("Wer spielt?","nick","select"),field("Thema","topic","text"));
  // Die lokale Vorschau liest ihre Moderationsnamen direkt aus dem lokalen Teamstand.
  const nicks=isLocalTeamPreview?localTeamNicks():moderatorOptions;
  controls.nick.add(new Option("Moderation auswählen",""));for(const nick of new Set([...nicks,draft.nick].filter(Boolean)))controls.nick.add(new Option(nick,nick));
  for(const name of Object.keys(controls))controls[name].value=draft[name];
  const actions=document.createElement("div");actions.className="schedule-editor-actions";
  const save=document.createElement("button");save.type="submit";save.className="panel-button";save.textContent=document.body.dataset.editorScheduleDraftOnly==='true'?"Zur Freigabe einreichen":"Sendung speichern";
  const remove=document.createElement("button");remove.type="button";remove.className="panel-button panel-button-secondary";remove.textContent="Sendung entfernen";remove.hidden=!draft.id;
  const cancel=document.createElement("button");cancel.type="button";cancel.className="panel-button panel-button-secondary";cancel.textContent="Verwerfen";
  cancel.addEventListener("click",async()=>{
    if(scheduleBusy||!mayEditSchedule())return;
    const generation=accountGeneration;let discarded=false;scheduleBusy=true;draftsChanged();const locked=[...scheduleFormHost.querySelectorAll('input,select,button')];locked.forEach(control=>control.disabled=true);feedback.textContent='Gespeicherten Stand laden …';
    try{
      if(isLocalTeamPreview)await window.radioRefreshSchedule?.();
      else{const data=await callable('getPublicSchedule',{week:draft.week});if(!data?.ready||data.week!==draft.week||!Number.isSafeInteger(data.revision)||!Array.isArray(data.entries))throw new Error('unavailable');window.dispatchEvent(new CustomEvent('radio:schedule-data',{detail:{week:draft.week,data}}));}
      if(!mayEditSchedule()||generation!==accountGeneration)return;scheduleDrafts.delete(draft.key);discarded=true;
    }catch{if(generation===accountGeneration)feedback.textContent='Der gespeicherte Plan konnte nicht geladen werden. Dein Entwurf bleibt erhalten. Bitte erneut versuchen.';}
    finally{scheduleBusy=false;locked.forEach(control=>control.disabled=false);if(discarded&&currentScheduleDraft===draft){const current=scheduleContext();if(current.week===draft.week&&current.day===draft.day){if(!draft.id||current.entries.some(entry=>String(entry.id)===String(draft.id)))renderScheduleEditor(draft.id||'new');else closeScheduleEditor();}}draftsChanged();}
  });
  const feedback=document.createElement("p");feedback.className="auth-message";feedback.setAttribute("role","status");
  if(context.revision!==draft.revision)feedback.textContent="Der Plan wurde inzwischen geändert. Dein Entwurf bleibt erhalten. Bitte verwerfen und neu laden.";
  else if(draft.dirty)feedback.textContent='Entwurf – noch nicht gespeichert.';
  else if(context.knuddelsSyncError)feedback.textContent=context.knuddelsSyncError;
  actions.append(save,remove,cancel);form.append(fields,actions,feedback);scheduleFormHost.append(top,form);placeScheduleEditor();
  const update=()=>{if(scheduleBusy)return;for(const name of Object.keys(controls))draft[name]=controls[name].value;draft.dirty=true;draft.command=null;feedback.textContent=scheduleContext().revision>draft.revision?'Der Plan wurde inzwischen geändert. Dein Entwurf bleibt erhalten. Bitte verwerfen und neu laden.':'Entwurf – noch nicht gespeichert.';draftsChanged();};
  form.addEventListener("input",update);form.addEventListener("change",update);
  let accepted=false;
  async function submit(operation) {
    if(!mayEditSchedule()||scheduleBusy||save.disabled||(operation==='save'&&!form.reportValidity()))return;
    const payload={operation,week:draft.week,expectedRevision:draft.revision,...(draft.id?{id:draft.id}:{})};
    if(operation==="save")payload.entry={date:draft.date,kind:"live",timing:"fixed",start:draft.start,end:draft.end,nick:draft.nick,topic:draft.topic.trim()};
    const signature=JSON.stringify(payload);if(!draft.command||draft.command.signature!==signature)draft.command={signature,payload:{...payload,commandId:crypto.randomUUID().replaceAll("-","")}};
    const identity=client?.auth.currentUser;
    const fieldsToLock=[...scheduleFormHost.querySelectorAll("input,select,button")];scheduleBusy=true;fieldsToLock.forEach(control=>control.disabled=true);feedback.textContent="Wird gespeichert …";draftsChanged();
    try {
      if(isLocalTeamPreview){
        const stored=JSON.parse(localStorage.getItem(demoScheduleKey)||"{}");const current=stored[draft.week]||context;
        if(current.revision!==draft.revision)throw new Error("Der Plan wurde inzwischen geändert. Bitte verwerfen und neu laden.");
        const entries=current.entries.filter(entry=>entry.id!==draft.id);
        const savedId=draft.id||crypto.randomUUID();if(operation==="save")entries.push({id:savedId,date:draft.date,kind:"live",timing:"fixed",start:draft.start,end:draft.end,moderator:draft.nick,topic:draft.topic.trim()});
        stored[draft.week]={ready:true,week:draft.week,revision:current.revision+1,entries};localStorage.setItem(demoScheduleKey,JSON.stringify(stored));
        scheduleDrafts.delete(draft.key);draft.id=savedId;draft.revision=current.revision+1;draft.dirty=false;draft.command=null;draft.key=[draft.week,draft.day,draft.id].join("|");if(operation==="save")scheduleDrafts.set(draft.key,draft);window.radioRefreshSchedule?.();feedback.textContent="Sendeplan lokal gespeichert.";
      }else{
        const draftOnly=document.body.dataset.editorScheduleDraftOnly==='true';
        const result=draftOnly ? await callable('submitEditorialDraft',{id:draft.command.payload.commandId,kind:'schedule',payload:draft.command.payload}) : await callable("submitScheduleChange",draft.command.payload);
        if(!mayEditSchedule()||client.auth.currentUser!==identity)return;
        if(result?.state!=='applied'&&!(result?.state==='pending'&&(draftOnly&&result.id===draft.command.payload.commandId||Number.isSafeInteger(result.firebaseRevision)||result.commandId===draft.command.payload.commandId)))throw Object.assign(new Error('Die Speicherung wurde nicht bestätigt. Dein Entwurf bleibt erhalten. Bitte erneut versuchen.'),{code:'functions/failed-precondition'});
        accepted=true;draft.dirty=false;scheduleDrafts.delete(draft.key);
        feedback.textContent=draftOnly?"Zur Freigabe eingereicht.":"Sendeplan gespeichert.";
        window.radioRefreshSchedule?.({ weeks: [draft.week, result.movedToWeek].filter(Boolean) });
      }
    }catch(error){if(mayEditSchedule()&&(isLocalTeamPreview||client.auth.currentUser===identity))feedback.textContent=errorMessage(error);}
    finally{scheduleBusy=false;fieldsToLock.forEach(control=>control.disabled=accepted&&form.contains(control));draftsChanged();}
  }
  form.addEventListener("submit",event=>{event.preventDefault();submit("save");});remove.addEventListener("click",()=>submit("delete"));
  draftsChanged();
}
window.addEventListener("radio:schedule-editor-open",event=>{
  if(!mayEditSchedule()||document.body.dataset.editorMode!=="edit")return;
  renderScheduleEditor(event.detail?.id || "new");
});
window.addEventListener("radio:schedule-data",()=>{
  resumeScheduleDraft();previewScheduleDrafts();
  if(!currentScheduleDraft||scheduleBusy||scheduleFormHost.hidden)return;
  const context=scheduleContext();
  if(context.week!==currentScheduleDraft.week||context.day!==currentScheduleDraft.day){closeScheduleEditor();return;}
  placeScheduleEditor();
  if(context.revision>currentScheduleDraft.revision&&currentScheduleDraft.dirty)scheduleFormHost.querySelector('[role="status"]').textContent="Der Plan wurde inzwischen geändert. Dein Entwurf bleibt erhalten. Bitte verwerfen und neu laden.";
});
function previewScheduleDrafts(){
  const allowed=mayEditSchedule(),context=scheduleContext();
  if(!allowed){scheduleDrafts.clear();currentScheduleDraft=null;pendingScheduleResume=null;}
  let entries=null;
  if(allowed&&document.body.dataset.page==="sendeplan"&&document.body.dataset.editorMode==="preview"){
    entries=[...context.entries];
    for(const draft of scheduleDrafts.values())if(draft.week===context.week&&draft.dirty){entries=entries.filter(entry=>String(entry.id)!==String(draft.id));entries.push({id:draft.id||draft.key,date:draft.date,kind:"live",timing:"fixed",start:draft.start,end:draft.end,moderator:draft.nick,topic:draft.topic});}
  }
  window.dispatchEvent(new CustomEvent("radio:schedule-preview",{detail:{week:context.week,entries}}));
}
window.addEventListener("radio:editingchange",()=>{const editing=mayEditSchedule()&&document.body.dataset.page==="sendeplan"&&document.body.dataset.editorMode==="edit";scheduleFormHost.hidden=!editing||!currentScheduleDraft;if(editing&&currentScheduleDraft)placeScheduleEditor();previewScheduleDrafts();});
window.addEventListener("radio:pagechange",()=>{const context=scheduleContext();if(currentScheduleDraft&&(context.week!==currentScheduleDraft.week||context.day!==currentScheduleDraft.day))closeScheduleEditor();});
window.addEventListener("radio:schedule-selection",()=>{const context=scheduleContext();if(currentScheduleDraft&&(context.week!==currentScheduleDraft.week||context.day!==currentScheduleDraft.day))closeScheduleEditor();previewScheduleDrafts();});
window.addEventListener("storage",event=>{if(isLocalTeamPreview&&event.key===demoScheduleKey)window.radioRefreshSchedule?.();});
window.addEventListener("radio:editor-access",previewScheduleDrafts);
window.addEventListener("radio:editor-access",draftsChanged);

function pollStatus(name, commandId, message, refresh) {
  if (polling.has(commandId)) return;
  let attempts = 0;
  const timer = window.setInterval(async () => {
    attempts += 1;
    try {
      const status = await callable(name, { commandId });
      if (status.state === "applied" || status.state === "rejected" || status.state === "superseded") {
        window.clearInterval(timer);
        polling.delete(commandId);
        message.textContent = status.resultMessage || (status.state === "applied" ? "Änderung übernommen." : "Änderung abgelehnt.");
        refresh?.();
      }
    } catch {
      window.clearInterval(timer);
      polling.delete(commandId);
    }
    if (attempts >= 36) {
      window.clearInterval(timer);
      polling.delete(commandId);
      message.textContent = "Der Auftrag wartet noch auf Knuddels. Du kannst den Status später erneut prüfen.";
    }
  }, 5_000);
  polling.set(commandId, timer);
}

window.addEventListener("radio:team-data", (event) => {
  if (event.detail?.error || !event.detail?.data) return;
  team = { ...event.detail.data, revision: Number.isInteger(event.detail.data.revision) ? event.detail.data.revision : 0 };
  // Offene Sendeplanentwürfe werden durch Teamabrufe nicht ersetzt.
});
