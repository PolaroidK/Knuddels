// Nur eine Übersicht über die vorhandenen Entwürfe im Arbeitsspeicher, kein eigener Datenbestand.
const sources = new Map();
export function registerDrafts(area, read) { sources.set(area, read); }
export function openDrafts() { return [...sources.values()].flatMap(read => read().drafts || []); }
export function editorBusy(area) { return area ? sources.get(area)?.().busy === true : [...sources.values()].some(read => read().busy); }
export function draftsChanged() { window.dispatchEvent(new Event('radio:draft-state')); }
function hasOpenWork() { return editorBusy() || openDrafts().length > 0; }
export function confirmDraftLoss() { return !hasOpenWork() || window.confirm('Du hast ungespeicherte Änderungen oder eine laufende Speicherung. Wirklich abmelden und offene Entwürfe verwerfen?'); }
export function resumePage(pageId) {
  window.dispatchEvent(new CustomEvent('radio:editor-resume', { detail: { pageId } }));
  return document.body.dataset.page === pageId && document.body.dataset.editorMode === 'edit';
}
window.addEventListener('beforeunload', event => {
  if (!hasOpenWork()) return;
  event.preventDefault(); event.returnValue = '';
});
