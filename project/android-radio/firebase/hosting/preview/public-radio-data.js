import { getRadioFirebaseClient } from "./firebase-client.js";
import { isLocalTeamPreview } from "./team-preview-data.js";

async function callPublic(name, payload) {
  const client = await getRadioFirebaseClient();
  if (!client) throw new Error("local_preview");
  const response = await client.callable(name)(payload || {});
  return response.data;
}

const scheduleWeeks = new Map();
const scheduleFreshMillis = 60_000;
let scheduleTimer = null;
let scheduleActive = true;
function scheduleContext() {
  const context = window.radioScheduleEditorContext?.();
  if (!context) return null;
  for (const week of scheduleWeeks.keys()) if (!context.weeks.includes(week)) scheduleWeeks.delete(week);
  return context;
}
function armScheduleCheck() {
  clearTimeout(scheduleTimer);
  scheduleTimer = null;
  if (!scheduleActive || document.hidden || document.body.dataset.page !== "sendeplan") return;
  const context = scheduleContext();
  if (!context) return;
  const at = scheduleWeeks.get(context.week)?.at;
  const remaining = at === undefined ? 0 : scheduleFreshMillis - (Date.now() - at);
  scheduleTimer = setTimeout(() => warmSchedule(), Math.max(1000, remaining));
}
async function loadPublicSchedule(week, force = false) {
  if (!scheduleActive) return;
  const context = scheduleContext();
  if (!context?.weeks.includes(week)) return;
  let record = scheduleWeeks.get(week);
  if (!record) { record = { at: null, data: null, error: null, flight: null, again: false }; scheduleWeeks.set(week, record); }
  // Normale Navigation teilt laufende Abrufe. Nur eine ausdrückliche Aktualisierung
  // nach dem Speichern braucht einen weiteren Abruf hinter dem bereits laufenden.
  if (record.flight) { if (force) record.again = true; return record.flight; }
  const age = Date.now() - record.at;
  if (!force && record.at !== null && age >= 0 && age < scheduleFreshMillis) {
    window.dispatchEvent(new CustomEvent("radio:schedule-data", { detail: { week, data: record.data, error: record.error } }));
    return;
  }
  record.flight = (async () => {
    do {
      record.again = false;
      record.at = Date.now();
      try {
        const data = await callPublic("getPublicSchedule", { week });
        if (!data || data.ready !== true || data.week !== week || !Array.isArray(data.entries)) throw new Error("schedule_unavailable");
        if (scheduleWeeks.get(week) !== record) return;
        if (!record.data || (data.revision ?? 0) >= (record.data.revision ?? 0)) record.data = data;
        record.error = null;
        window.dispatchEvent(new CustomEvent("radio:schedule-data", { detail: { week, data: record.data } }));
      } catch (error) {
        if (scheduleWeeks.get(week) !== record) return;
        record.error = error;
        window.dispatchEvent(new CustomEvent("radio:schedule-data", { detail: { week, error } }));
      }
    } while (record.again && scheduleContext()?.weeks.includes(week));
  })().finally(() => { record.flight = null; });
  return record.flight;
}
async function warmSchedule(week, force = false, changedWeeks = []) {
  if (isLocalTeamPreview || !scheduleActive || (document.hidden && !force)) return;
  const context = scheduleContext();
  if (!context) return;
  await loadPublicSchedule(week || context.week, force);
  if (!scheduleActive) return;
  armScheduleCheck();
  for (const changed of new Set(Array.isArray(changedWeeks) ? changedWeeks : [])) {
    if (changed !== (week || context.week)) await loadPublicSchedule(changed, true);
  }
  // Erst die gewählte Woche bestätigen, danach fehlende Nachbarwochen sequenziell laden.
  for (const next of scheduleContext()?.weeks || []) {
    if (!scheduleActive || document.hidden) break;
    if (!scheduleWeeks.get(next)?.data) await loadPublicSchedule(next);
  }
}
window.addEventListener("radio:schedule-request", event => warmSchedule(event.detail?.week, event.detail?.force === true, event.detail?.changedWeeks));
document.addEventListener("visibilitychange", () => { if (document.hidden) { clearTimeout(scheduleTimer); scheduleTimer = null; } else warmSchedule(); });
window.addEventListener("pagehide", () => { scheduleActive = false; clearTimeout(scheduleTimer); scheduleTimer = null; scheduleWeeks.clear(); });
window.addEventListener("pageshow", () => { scheduleActive = true; warmSchedule(); });

window.addEventListener("radio:pagechange", armScheduleCheck);

// Die erste Navigation kann schon vor dem Laden dieses Moduls stattgefunden haben.
warmSchedule();
