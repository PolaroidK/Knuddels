// Helle oder dunkle Darstellung anwenden.
import { markAllContents, readableContent } from './content-contrast.mjs';
import { withoutObservation } from './observation.mjs';
import { pageState } from './page-state.mjs';
import { store } from './preferences.mjs';

export const media = matchMedia('(prefers-color-scheme: dark)');

export function showTheme() {
  pageState.page.dataset.polaroidForum = store.preferences.theme === 'system' ? (media.matches ? 'dark' : 'light') : store.preferences.theme;
}

export function applyTheme() {
  showTheme();
  markAllContents();
  if (!pageState.refreshing) withoutObservation(readableContent);
}
