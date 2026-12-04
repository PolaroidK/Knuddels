// Merken und Wichtig-Markierungen setzen und anzeigen.
import { button } from './dom.mjs';
import { say } from './notice.mjs';
import { marksChanged, save, store } from './preferences.mjs';
import { resolveThreadId } from './thread-identity.mjs';

function toggleBookmark(id) {
  if (!id) return;
  const index = store.preferences.bookmarks.indexOf(id);
  if (index >= 0) store.preferences.bookmarks.splice(index, 1);
  else if (store.preferences.bookmarks.length < 500) store.preferences.bookmarks.push(id);
  else { say('Die lokale Merkliste enthält bereits 500 Themen. Entferne zuerst einen Eintrag.'); return; }
  rememberTitle(id);
  say(index >= 0 ? 'Thema nicht mehr gemerkt.' : 'Thema gemerkt.');
  marksChanged(); save();
}

export function bookmark(id, thread = false) {
  const control = button('☆', async () => {
    const target = thread ? await resolveThreadId(control) : id;
    if (target) toggleBookmark(target);
  }, 'pf-bookmark');
  control.dataset.pfBookmark = id || '';
  return control;
}

export function importantButton(id, post = false, thread = false) {
  const control = button(post ? 'Wichtig' : '!', async () => {
    if (thread) { id = await resolveThreadId(control); if (!id) return; }
    const key = post ? 'importantPosts' : 'important', items = store.preferences[key], index = items.indexOf(id);
    if (index >= 0) items.splice(index, 1);
    else if (items.length < 500) items.push(id);
    else { say('Es sind bereits 500 Wichtig-Markierungen gespeichert. Entferne zuerst eine Markierung.'); return; }
    rememberTitle(id, post);
    say(index >= 0 ? 'Wichtig-Markierung entfernt.' : (post ? 'Beitrag' : 'Thema') + ' für dich als wichtig markiert.');
    marksChanged(); save();
  }, post ? 'pf-post-important-control pf-header-action' : 'pf-important');
  control.dataset[post ? 'pfImportantPost' : 'pfImportant'] = id || '';
  updateImportant(control); return control;
}

export function updateImportant(control) {
  const post = control.hasAttribute('data-pf-important-post');
  const id = post ? control.dataset.pfImportantPost : control.dataset.pfImportant;
  const active = store.preferences[post ? 'importantPosts' : 'important'].includes(id);
  const label = active ? 'Wichtig-Markierung ' + (post ? 'des Beitrags' : 'des Themas') + ' entfernen' : (post ? 'Beitrag' : 'Thema') + ' als wichtig markieren';
  control.setAttribute('aria-pressed', String(active)); control.setAttribute('aria-label', label); control.title = active ? 'Nicht mehr wichtig' : 'Als wichtig markieren';
}

export function updateBookmark(control) {
  const active = store.preferences.bookmarks.includes(control.dataset.pfBookmark);
  control.textContent = (active ? '★' : '☆') + (control.id === 'pf-thread-bookmark' ? (active ? ' Gemerkt' : ' Merken') : '');
  control.setAttribute('aria-pressed', String(active));
  control.setAttribute('aria-label', active ? 'Aus lokaler Merkliste entfernen' : 'Thema lokal merken');
  control.title = active ? 'Nicht mehr merken' : 'Merken';
}

export function rememberTitle(id, post = false) {
  const row = [...document.querySelectorAll('.pf-topic-row')].find(node => node.querySelector('[data-pf-bookmark]')?.dataset.pfBookmark === id);
  const heading = document.querySelector('#breadcrumbs h1:last-of-type')?.textContent.trim();
  const title = post ? heading : row?.querySelector('h1 a')?.textContent.trim() || heading;
  if (title && store.preferences.titles[id] !== title.slice(0, 240)) { store.preferences.titles[id] = title.slice(0, 240); return true; }
  return false;
}

export function updateThreadBookmark() {
  for (const control of document.querySelectorAll('[data-pf-bookmark]')) updateBookmark(control);
  for (const control of document.querySelectorAll('[data-pf-important],[data-pf-important-post]')) updateImportant(control);
}
