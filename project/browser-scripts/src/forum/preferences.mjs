// Persönliche Einstellungen und Markierungen laden, abgleichen und speichern.
import { model } from './model.mjs';
import { say } from './notice.mjs';
import { withoutObservation } from './observation.mjs';

const storageKey = 'forum.preferences.v1';
export const store = { preferences: readInitial() };
let savedPreferences = structuredClone(store.preferences), persisted = false;
let notifyMarks = () => {}, notifyCount = () => {};

function readInitial() {
  try { return model.settings(typeof GM_getValue === 'function' ? GM_getValue(storageKey, null) : null); }
  catch { return model.settings(null); }
}

// Darstellungen melden hier an, wie sie geänderte Markierungen übernehmen.
export function onMarksChanged(marks, count) { notifyMarks = marks; notifyCount = count; }

export function marksChanged() { notifyMarks(); }

function storedPreferences() {
  const value = GM_getValue(storageKey, null);
  return value === null && !persisted ? savedPreferences : model.settings(value);
}

export function save() {
  store.preferences = model.settings(store.preferences);
  if (typeof GM_getValue === 'function') try {
    const own = JSON.stringify(store.preferences), wanted = store.preferences;
    store.preferences = model.merge(savedPreferences, store.preferences, storedPreferences());
    if (['bookmarks', 'important', 'importantPosts'].some(key => wanted[key].some(id => !store.preferences[key].includes(id) && !savedPreferences[key].includes(id)))) say('Es sind bereits 500 Einträge gespeichert. Entferne zuerst einen Eintrag.');
    if (own !== JSON.stringify(store.preferences)) withoutObservation(notifyMarks);
  } catch { /* Der Schreibversuch meldet einen nicht verfügbaren Speicher. */ }
  notifyCount();
  if (typeof GM_setValue !== 'function') { say('Die Einstellung gilt nur für diese geöffnete Seite; Scriptmanager-Speicher ist nicht verfügbar.'); return; }
  try { GM_setValue(storageKey, JSON.stringify(store.preferences)); savedPreferences = structuredClone(store.preferences); persisted = true; }
  catch { say('Die Einstellung konnte nicht dauerhaft gespeichert werden und gilt nur für diese geöffnete Seite.'); }
}

// Nach Browser-Rückkehr die inzwischen gespeicherte Sammlung übernehmen.
export function reloadPreferences() {
  if (typeof GM_getValue !== 'function') return false;
  try {
    store.preferences = model.merge(savedPreferences, store.preferences, storedPreferences());
    savedPreferences = structuredClone(storedPreferences());
    return true;
  } catch { return false; /* Bisherigen Stand weiterverwenden. */ }
}
