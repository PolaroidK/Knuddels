import { isLocalTeamPreview } from './team-preview-data.js';
import { ASSIGNABLE_KEYS, PAGE_KEYS, PAGE_DRAFT_KEYS } from './permissions.generated.mjs';

// Schlüssel und Seitenzuordnung stammen aus dem führenden Katalog functions/permissions.js.
export const pagePermissionKeys = PAGE_KEYS;
export const pageDraftPermissionKeys = PAGE_DRAFT_KEYS;
// musicUse und manageModerators sind abgeleitete Fähigkeiten, keine vergebbaren Rechte.
const keys = [...ASSIGNABLE_KEYS, 'musicUse', 'manageModerators'];
let current = Object.fromEntries(keys.map(key => [key,false]));
export function setEditorPermissions(values) {
  // Nur ausdrücklich bestätigte Rechte gelten; ein fehlender Schlüssel bedeutet false.
  current = Object.fromEntries(keys.map(key => [key,values?.[key] === true]));
  for (const key of keys) document.body.dataset['editorCan' + key[0].toUpperCase() + key.slice(1)] = String(current[key]);
}
export function editorMay(key) {
  if (isLocalTeamPreview) {
    const role = document.body.dataset.previewRole;
    return role === 'admin' || key === 'scheduleEdit' && role === 'scheduleEditor';
  }
  return current[key] === true;
}
export function permissionSignature() { return keys.map(key => editorMay(key) ? '1' : '0').join(''); }
