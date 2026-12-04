// Geöffnete Seite aufbereiten und Markierungen überall anzeigen.
import { updateCollectionCount } from './collection.mjs';
import { readableContent } from './content-contrast.mjs';
import { nativeElements } from './dom.mjs';
import { enhanceForums } from './forum-overview.mjs';
import { rememberTitle, updateThreadBookmark } from './marks.mjs';
import { fitNativeMenus } from './native-menus.mjs';
import { enhanceNativeUI, keyboardControls } from './native-ui.mjs';
import { withoutObservation } from './observation.mjs';
import { pageState } from './page-state.mjs';
import { enhancePosts } from './posts.mjs';
import { onMarksChanged, save, store } from './preferences.mjs';
import { hasShell, makeShell } from './shell.mjs';
import { enhancePostJumps, enhanceThreadBookmark } from './thread-tools.mjs';
import { enhanceRow, rememberListedTitles, topicCells, updateLists } from './topic-list.mjs';

export function updateMarks() {
  if (!hasShell()) return;
  updateLists();
  if (document.body) withoutObservation(() => { enhancePosts(); enhancePostJumps(); updateThreadBookmark(); });
  updateCollectionCount();
}

onMarksChanged(updateMarks, updateCollectionCount);

function rememberMarkedTitles() {
  let changed = rememberListedTitles();
  const threadId = document.querySelector('#pf-thread-bookmark')?.dataset.pfBookmark;
  if (threadId && (store.preferences.bookmarks.includes(threadId) || store.preferences.important.includes(threadId))) changed = rememberTitle(threadId) || changed;
  for (const control of document.querySelectorAll('[data-pf-important-post][aria-pressed=true]')) changed = rememberTitle(control.dataset.pfImportantPost, true) || changed;
  return changed;
}

export function refreshPage() {
  pageState.refreshing = true;
  try {
    makeShell(); if (!hasShell()) return;
    for (const content of nativeElements('#body_col td.post-content')) {
      if (content.parentElement.closest('td.post-content')) continue;
      const body = content.querySelector(':scope > .post_inner') || content;
      body.classList.add('pf-content-body');
    }
    for (const cell of nativeElements(topicCells)) {
      if (cell.closest('#body_col') && cell.tagName === 'TD') enhanceRow(cell.closest('tr'), cell);
    }
    updateLists();
    enhanceForums(); enhancePosts(); enhanceNativeUI(); readableContent(); enhanceThreadBookmark(); enhancePostJumps(); keyboardControls(); fitNativeMenus();
    if (rememberMarkedTitles()) save();
  } finally { pageState.refreshing = false; }
}
