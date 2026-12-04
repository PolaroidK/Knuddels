import { editorMay } from './editor-permissions.js';
import { isLocalTeamPreview } from './team-preview-data.js';
import { createChristmasLights } from './xmas-frame.js?v=60ed0ba36d88';
import { installChristmasSnowfall } from './christmas-snowfall.js?v=3ec6af458b0b';

const section = document.getElementById('seasonal-settings');
const designsLink = document.getElementById('designs-link');
const toggle = document.getElementById('seasonal-appearance');
const feedback = document.getElementById('seasonal-feedback');
const shell = document.querySelector('.radio-shell');
const deck = shell.querySelector('.radio-deck');
const setSnowProfile = installChristmasSnowfall(document.querySelector('.christmas-snowfall'));
// Im Player fällt eigener Schnee, der auf dem Playerboden liegen bleibt.
const setPlayerSnowProfile = installChristmasSnowfall(deck.querySelector('.seasonal-player-snow'));
const placeBulbs = createChristmasLights(deck, scene => {
  setSnowProfile?.(scene.snow);
  setPlayerSnowProfile?.(scene.playerSnow);
});

let client;
let appearance = isLocalTeamPreview && new URLSearchParams(location.search).get('appearance') === 'christmas'
  ? 'christmas' : 'standard';
let saving = false;
let pendingAppearance = null;
let snapshotVersion = 0;
const mayManageDesigns = () => editorMay('designManage');

function render() {
  const changed = document.documentElement.dataset.appearance !== appearance;
  document.documentElement.dataset.appearance = appearance;
  if (changed) window.dispatchEvent(new Event('radio:appearancechange'));
  if (changed && appearance === 'christmas') placeBulbs();
  toggle.checked = (pendingAppearance ?? appearance) === 'christmas';
  const allowed = mayManageDesigns();
  toggle.disabled = saving || !allowed;
  section.hidden = !allowed;
  if (designsLink.hidden === allowed) {
    designsLink.hidden = !allowed;
    window.dispatchEvent(new Event('radio:admin-navigation'));
  }
}

new ResizeObserver(() => {
  if (appearance === 'christmas') placeBulbs();
}).observe(deck);

window.addEventListener('radio:editor-access', render);
window.addEventListener('radio:demo-access', render);
toggle.addEventListener('change', async () => {
  if (!mayManageDesigns()) return render();
  const next = toggle.checked ? 'christmas' : 'standard';
  if (isLocalTeamPreview) {
    appearance = next;
    feedback.textContent = 'Lokale Vorschau geändert.';
    render();
    return;
  }
  if (!client || saving) return render();
  const beforeSave = snapshotVersion;
  saving = true;
  pendingAppearance = next;
  feedback.textContent = 'Wird gespeichert …';
  render();
  try {
    await client.callable('setSeasonalAppearance')({ appearance: next });
    if (snapshotVersion === beforeSave) appearance = next;
    feedback.textContent = 'Gestaltung gespeichert.';
  } catch {
    feedback.textContent = 'Die Gestaltung konnte nicht gespeichert werden. Bitte versuche es erneut.';
  } finally {
    saving = false;
    pendingAppearance = null;
    render();
  }
});

render();
try {
  client = isLocalTeamPreview ? null : await (await import('./firebase-client.js')).getRadioFirebaseClient();
  if (client) {
    const { doc, onSnapshot } = await import('https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js');
    onSnapshot(doc(client.db, 'appearanceSettings', 'current'), { includeMetadataChanges: true }, snapshot => {
      if (snapshot.metadata?.fromCache || snapshot.metadata?.hasPendingWrites) return;
      snapshotVersion++;
      appearance = snapshot.data()?.appearance === 'christmas' ? 'christmas' : 'standard';
      render();
    }, () => { feedback.textContent = 'Die aktuelle Gestaltung konnte nicht geladen werden.'; });
  }
} catch {
  feedback.textContent = 'Die aktuelle Gestaltung konnte nicht geladen werden.';
}
